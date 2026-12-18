import Link from 'next/link'
import type { Summary } from '../lib/summary'

export default function MeetingResult({ result, meetingId }: { result: Summary; meetingId?: string }) {
  return <div className="result-content">
    <section aria-labelledby="summary-heading">
      <h2 id="summary-heading">Резюме встречи</h2>
      <p className="headline">{result.summary}</p>
    </section>
    <section aria-labelledby="tasks-heading">
      <h2 id="tasks-heading">Задачи{result.tasks.length > 0 && ` · ${result.tasks.length}`}</h2>
      {result.tasks.length === 0 ? <p className="status">На встрече не зафиксировали задач.</p> :
        <ol className="tasks">{result.tasks.map(({ task, owner, deadline }, index) =>
          <li key={index}>
            {meetingId ? <Link className="task-link" href={`/meetings/${meetingId}/tasks/${index + 1}`}>{task} <span aria-hidden="true">↗</span></Link> : <span>{task}</span>}
            {(owner || deadline) && <div className="task-details">
              {owner && <span className="chip"><span className="sr-only">Ответственный: </span>{owner}</span>}
              {deadline && <span className="chip">Срок: {deadline}</span>}
            </div>}
          </li>)}
        </ol>}
    </section>
  </div>
}
