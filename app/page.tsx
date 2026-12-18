'use client'

import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { EXAMPLE, isRecord, isSummary, MAX_TRANSCRIPT_LENGTH, validateTranscript } from '../lib/summary'
import type { Summary } from '../lib/summary'

type State = { phase: 'idle' | 'loading' } | { phase: 'error'; message: string } | { phase: 'done'; result: Summary }

export default function Home() {
  const [transcript, setTranscript] = useState('')
  const [state, setState] = useState<State>({ phase: 'idle' })
  const [inputError, setInputError] = useState<string | null>(null)
  const [processingStage, setProcessingStage] = useState<'send' | 'model'>('send')
  const field = useRef<HTMLTextAreaElement>(null)
  const pending = useRef(false)
  const loading = state.phase === 'loading'

  function update(text: string) {
    setTranscript(text)
    setInputError(null)
    setState({ phase: 'idle' })
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending.current) return
    const invalid = validateTranscript(transcript)
    if (invalid) {
      setInputError(invalid)
      field.current?.focus()
      return
    }

    pending.current = true
    setInputError(null)
    setProcessingStage('send')
    setState({ phase: 'loading' })
    try {
      const response = await fetch('/api/summarize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/x-ndjson' },
        body: JSON.stringify({ transcript }),
        signal: AbortSignal.timeout(48_000),
      })
      if (response.ok && response.body && response.headers.get('content-type')?.startsWith('application/x-ndjson')) {
        const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
        let buffer = ''
        try {
          for (;;) {
            const { value, done } = await reader.read()
            if (done) break
            buffer += value
            const lines = buffer.split('\n')
            buffer = lines.pop() ?? ''
            for (const line of lines) {
              const event: unknown = JSON.parse(line)
              if (!isRecord(event)) continue
              if (event.stage === 'model') setProcessingStage('model')
              if (event.stage === 'ready' && isSummary(event.result)) {
                setState({ phase: 'done', result: event.result })
                return
              }
              if (event.stage === 'error' && typeof event.message === 'string') {
                setState({ phase: 'error', message: event.message })
                return
              }
            }
          }
        } finally {
          reader.releaseLock()
        }
        setState({ phase: 'error', message: 'Ответ прервался. Попробуйте ещё раз.' })
        return
      }
      const payload: unknown = await response.json().catch(() => null)
      if (!response.ok || !isSummary(payload)) {
        setState({
          phase: 'error',
          message: isRecord(payload) && typeof payload.message === 'string'
            ? payload.message : 'Не удалось составить резюме. Попробуйте ещё раз.',
        })
      } else {
        setState({ phase: 'done', result: payload })
      }
    } catch (error) {
      const timedOut = error instanceof Error && error.name === 'TimeoutError'
      setState({
        phase: 'error',
        message: timedOut ? 'Обработка заняла слишком много времени. Попробуйте ещё раз.'
          : 'Не удалось связаться с сервером. Проверьте соединение и попробуйте ещё раз.',
      })
    } finally { pending.current = false }
  }

  return (
    <main className="shell">
      <div className="brand"><span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>Бриф</div>
      <header className="hero">
        <h1>Встреча в двух словах.</h1>
        <p>Из расшифровки — в договорённости и задачи.</p>
      </header>

      <form className="panel editor" onSubmit={submit}>
        <div className="form-heading">
          <label htmlFor="transcript">Текст встречи</label>
          <button type="button" className="secondary" disabled={loading} onClick={() => {
            update(EXAMPLE)
            field.current?.focus()
          }}>Вставить пример</button>
        </div>
        <textarea
          ref={field}
          id="transcript"
          value={transcript}
          readOnly={loading}
          aria-invalid={Boolean(inputError)}
          aria-describedby={inputError ? 'input-error limit privacy' : 'limit privacy'}
          placeholder="Вставьте расшифровку встречи…"
          onChange={event => update(event.target.value)}
        />
        {inputError && <p className="error" role="alert" id="input-error">{inputError}</p>}
        <div className="form-actions">
          <span id="limit" className={transcript.length > MAX_TRANSCRIPT_LENGTH ? 'over-limit' : ''}>
            {transcript.length.toLocaleString('ru-RU')} / 16 000
          </span>
          <button type="submit" className="primary" disabled={loading}>
            {loading ? 'Готовим резюме…' : state.phase === 'error' ? 'Повторить запрос' : 'Получить резюме'}
            {!loading && <span aria-hidden="true">↗</span>}
          </button>
        </div>
        <p id="privacy" className="privacy">Текст передаётся внешнему провайдеру для обработки. Приложение не сохраняет расшифровки.</p>
      </form>

      <div className="panel result" role="region" aria-label="Результат встречи" aria-live="polite">
        {state.phase === 'idle' && <p className="status">Здесь появятся краткое резюме и список задач.</p>}
        {state.phase === 'loading' && <div>
          <h2>Подготовка резюме</h2>
          <ol className="processing">
            <li data-current={processingStage === 'send'}>{processingStage === 'send' ? 'Проверяем и отправляем текст' : 'Текст отправлен'}</li>
            <li data-current={processingStage === 'model'}>GPT‑6 Luna составляет резюме и выделяет задачи</li>
            <li>Резюме и список задач</li>
          </ol>
        </div>}
        {state.phase === 'error' && <p role="alert" className="error">{state.message} Введённый текст остался в поле.</p>}
        {state.phase === 'done' && <div className="result-content">
          <section aria-labelledby="summary-heading">
            <h2 id="summary-heading">Резюме встречи</h2>
            <p className="headline">{state.result.summary}</p>
          </section>
          <section aria-labelledby="tasks-heading">
            <h2 id="tasks-heading">Задачи{state.result.tasks.length > 0 && ` · ${state.result.tasks.length}`}</h2>
            {state.result.tasks.length === 0 ? <p className="status">На встрече не зафиксировали задач.</p> :
              <ol className="tasks">{state.result.tasks.map(({ task, owner, deadline }, index) =>
                <li key={index}>
                  <span>{task}</span>
                  {(owner || deadline) && <div className="task-details">
                    {owner && <span className="chip"><span className="sr-only">Ответственный: </span>{owner}</span>}
                    {deadline && <span className="chip">Срок: {deadline}</span>}
                  </div>}
                </li>
              )}</ol>}
          </section>
        </div>}
      </div>
    </main>
  )
}
