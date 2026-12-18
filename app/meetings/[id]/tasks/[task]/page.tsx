import Link from 'next/link'
import { cookies } from 'next/headers'
import { notFound } from 'next/navigation'
import { historyCookie, readMeeting, validOwner } from '../../../../../lib/history'

export default async function TaskPage({ params }: { params: Promise<{ id: string; task: string }> }) {
  const { id, task } = await params
  const owner = validOwner((await cookies()).get(historyCookie)?.value)
  const meeting = owner ? readMeeting(owner, id) : null
  const item = /^[1-9][0-9]*$/.test(task) ? meeting?.result.tasks[Number(task) - 1] : null
  if (!meeting || !item) notFound()
  const position = Number(task)
  const count = meeting.result.tasks.length
  const meetingUrl = '/meetings/' + id
  return <main className="shell">
    <Link className="task-link" href={meetingUrl}>← К встрече</Link>
    <div className="panel result">
      <h2>Задача {position} из {count}</h2>
      <h1 className="detail-title">{item.task}</h1>
      <dl className="task-meta">
        <div><dt>Ответственный</dt><dd>{item.owner ?? 'Не указан'}</dd></div>
        <div><dt>Срок</dt><dd>{item.deadline ?? 'Не указан'}</dd></div>
      </dl>
    </div>
    <section className="panel result" aria-labelledby="task-context">
      <h2 id="task-context">Контекст встречи</h2>
      <p className="transcript-text">{meeting.result.summary}</p>
      <Link className="task-link transcript-link" href={meetingUrl + '#transcript'}>Открыть исходную расшифровку ↗</Link>
    </section>
    {count > 1 && <nav className="task-pager" aria-label="Навигация по задачам">
      {position > 1 && <Link className="task-link" href={meetingUrl + '/tasks/' + (position - 1)}>← Предыдущая задача</Link>}
      {position < count && <Link className="task-link" href={meetingUrl + '/tasks/' + (position + 1)}>Следующая задача →</Link>}
    </nav>}
  </main>
}
