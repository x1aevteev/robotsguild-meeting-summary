import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EXAMPLE, isSummary } from '../lib/summary.ts'
import { summarize, ProviderError } from '../lib/provider.ts'
import { createHandler, createLimiter } from '../lib/api.ts'

const summary = {
  summary: 'Команда договорилась выпустить первую версию в пятницу.',
  tasks: [
    { task: 'Подготовить макет', owner: 'Аня', deadline: null },
    { task: 'Проверить форму', owner: 'Борис', deadline: null },
  ],
}

const response = (value: unknown) => Response.json({
  status: 'completed',
  output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(value) }] }],
})

const request = (transcript: string) => new Request('http://localhost/api/summarize', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ transcript }),
})

// Adapted from tests/summary.test.ts in Meeting Summarizer.
test('accepts a complete summary, null metadata and an empty task list', () => {
  assert.equal(isSummary(summary), true)
  assert.equal(isSummary({ ...summary, tasks: [] }), true)
})

test('rejects missing fields, wrong types and malformed tasks', () => {
  for (const value of [null, [], {}, { ...summary, summary: '' }, { ...summary, tasks: 'not an array' },
    { ...summary, tasks: [null] }, { ...summary, tasks: [{ task: 'Review' }] },
    { ...summary, tasks: [{ task: 'Review', owner: 42, deadline: null }] }]) {
    assert.equal(isSummary(value), false)
  }
})

test('sends a structured request and preserves absent deadlines from the brief fixture', async () => {
  const result = await summarize(EXAMPLE, 'dummy', async (url, init) => {
    assert.equal(url, 'https://api.proxyapi.ru/v1/responses')
    const body = JSON.parse(String(init?.body))
    assert.equal(body.model, 'openai/gpt-6-luna')
    assert.equal(body.input, EXAMPLE)
    assert.equal(body.store, false)
    assert.match(body.instructions, /Общая дата релиза не является дедлайном/)
    assert.equal(body.text.format.strict, true)
    return response(summary)
  })
  assert.deepEqual(result, summary)
})

test('mapped provider errors cover malformed output, unavailable service and timeout', async () => {
  await assert.rejects(() => summarize(EXAMPLE, 'dummy', async () => response({})), { kind: 'invalid' })
  await assert.rejects(() => summarize(EXAMPLE, 'dummy', async () => new Response(null, { status: 429 })), { kind: 'unavailable' })
  await assert.rejects(() => summarize(EXAMPLE, 'dummy', async (_url, init) => {
    await new Promise(resolve => setTimeout(resolve, 10))
    throw init?.signal?.reason
  }, 1), { kind: 'timeout' })
})

test('empty or oversized input never reaches the provider', async () => {
  const post = createHandler({ getKey: () => 'dummy', run: async () => { throw new Error('unexpected provider call') } })
  for (const text of ['', ' \t\n', 'x'.repeat(16_001)]) {
    assert.equal((await post(request(text))).status, 400)
  }
  assert.equal((await post(request('x'.repeat(100_001)))).status, 413)
})

test('a provider timeout is retryable using the same input', async () => {
  let attempts = 0
  const post = createHandler({ getKey: () => 'dummy', run: async transcript => {
    assert.equal(transcript, EXAMPLE)
    if (attempts++ === 0) throw new ProviderError('timeout')
    return summary
  } })
  assert.equal((await post(request(EXAMPLE))).status, 504)
  assert.deepEqual(await (await post(request(EXAMPLE))).json(), summary)
})

test('limiter bounds both individual clients and global allowance', () => {
  const clientLimit = createLimiter()
  for (let n = 0; n < 8; n++) assert.equal(clientLimit('one', 100), null)
  assert.equal(clientLimit('one', 100), 3600)
  assert.equal(clientLimit('one', 3_600_100), null)
  const globalLimit = createLimiter()
  for (let n = 0; n < 60; n++) assert.equal(globalLimit(String(n), 100), null)
  assert.equal(globalLimit('new', 100), 86400)
  assert.equal(globalLimit('new', 86_400_100), null)
})

test('streams the model stage before the validated result', async () => {
  let finish!: (value: typeof summary) => void
  const post = createHandler({
    getKey: () => 'dummy',
    run: () => new Promise(resolve => { finish = resolve }),
  })
  const req = request(EXAMPLE)
  req.headers.set('Accept', 'application/x-ndjson')
  const res = await post(req)
  assert.match(res.headers.get('content-type') ?? '', /application\/x-ndjson/)
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader()
  assert.deepEqual(JSON.parse((await reader.read()).value!), { stage: 'model' })
  finish(summary)
  assert.deepEqual(JSON.parse((await reader.read()).value!), { stage: 'ready', result: summary })
  assert.equal((await reader.read()).done, true)
})
