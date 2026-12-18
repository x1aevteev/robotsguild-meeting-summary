import { isIP } from 'node:net'
import { isRecord, validateTranscript } from './summary.ts'
import { ProviderError, summarize } from './provider.ts'
import type { Summary } from './summary.ts'

const BODY_LIMIT = 100_000
const WINDOW = 60 * 60 * 1000
const DAY = 24 * WINDOW
const PER_IP = 8
const DAILY = 60

// Deliberately process-local: one VPS worker. Charging failures are not retried automatically.
export function createLimiter() {
  let dayStart = 0
  let total = 0
  const clients = new Map<string, { started: number; count: number }>()

  return (key: string, now = Date.now()): number | null => {
    if (dayStart === 0 || now - dayStart >= DAY) { dayStart = now; total = 0 }
    if (total >= DAILY) return Math.max(1, Math.ceil((dayStart + DAY - now) / 1000))
    for (const [ip, entry] of clients) if (now - entry.started >= WINDOW) clients.delete(ip)
    const entry = clients.get(key) ?? { started: now, count: 0 }
    if (entry.count >= PER_IP) return Math.max(1, Math.ceil((entry.started + WINDOW - now) / 1000))
    entry.count++
    total++
    clients.set(key, entry)
    return null
  }
}

async function readBody(request: Request): Promise<unknown> {
  if (Number(request.headers.get('content-length')) > BODY_LIMIT) throw new RangeError()
  if (!request.body) return null
  const reader = request.body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let received = 0
  let text = ''
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      received += value.byteLength
      if (received > BODY_LIMIT) {
        await reader.cancel().catch(() => {})
        throw new RangeError()
      }
      text += decoder.decode(value, { stream: true })
    }
    return JSON.parse(text + decoder.decode())
  } finally { reader.releaseLock() }
}

function json(body: unknown, status: number, retryAfter?: number) {
  return Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store', ...(retryAfter && { 'Retry-After': String(retryAfter) }) },
  })
}

export function createHandler({
  getKey = () => process.env.PROXYAPI_API_KEY?.trim(),
  run = summarize as (transcript: string, key: string) => Promise<Summary>,
  limit = createLimiter(),
  trustedProxy = () => process.env.TRUST_PROXY_IP === '1',
  save = (_text: string, _result: Summary): string | void => {},
} = {}) {
  return async function post(request: Request) {
    if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
      return json({ message: 'Отправьте расшифровку в формате JSON.' }, 415)
    }
    let body: unknown
    try { body = await readBody(request) } catch (error) {
      return error instanceof RangeError
        ? json({ message: 'Расшифровка слишком длинная.' }, 413)
        : json({ message: 'Не удалось прочитать запрос.' }, 400)
    }
    const transcript = isRecord(body) && typeof body.transcript === 'string' ? body.transcript : ''
    const invalid = validateTranscript(transcript)
    if (invalid) return json({ message: invalid }, 400)
    const key = getKey()
    if (!key) return json({ message: 'Сервис обработки не настроен.' }, 503)
    const proxyIP = trustedProxy() ? (request.headers.get('x-real-ip') ?? '') : ''
    const retryAfter = limit(isIP(proxyIP) ? proxyIP : 'shared')
    if (retryAfter !== null) {
      return json({ message: 'Достигнут лимит запросов. Попробуйте позже.' }, 429, retryAfter)
    }
    if (request.headers.get('accept') === 'application/x-ndjson') {
      const encoder = new TextEncoder()
      let cancelled = false
      const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
          const emit = (event: object) => {
            if (!cancelled) controller.enqueue(encoder.encode(JSON.stringify(event) + '\n'))
          }
          emit({ stage: 'model' })
          try {
            const result = await run(transcript.trim(), key)
            const meetingId = save(transcript, result)
            emit({ stage: 'ready', result, meetingId })
          } catch (error) {
            emit({ stage: 'error', message: error instanceof ProviderError && error.kind === 'timeout'
              ? 'Обработка заняла слишком много времени. Попробуйте ещё раз.'
              : 'Не удалось составить резюме. Попробуйте ещё раз.' })
          } finally {
            if (!cancelled) controller.close()
          }
        },
        cancel() { cancelled = true },
      })
      return new Response(stream, { headers: {
        'Content-Type': 'application/x-ndjson; charset=utf-8',
        'Cache-Control': 'no-store, no-transform',
        'X-Accel-Buffering': 'no',
      } })
    }
    try {
      const result = await run(transcript.trim(), key)
      save(transcript, result)
      return json(result, 200)
    } catch (error) {
      if (error instanceof ProviderError && error.kind === 'timeout') {
        return json({ message: 'Обработка заняла слишком много времени. Попробуйте ещё раз.' }, 504)
      }
      return json({ message: 'Не удалось составить резюме. Попробуйте ещё раз.' }, 502)
    }
  }
}
