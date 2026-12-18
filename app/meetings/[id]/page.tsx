import { cookies } from 'next/headers'
import { notFound } from 'next/navigation'
import { historyCookie, readMeeting, validOwner } from '../../../lib/history'
import MeetingResult from '../../meeting-result'

export default async function MeetingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const owner = validOwner((await cookies()).get(historyCookie)?.value)
  const meeting = owner ? readMeeting(owner, id) : null
  if (!meeting) notFound()
  return <main className="shell">
    <h1 className="detail-title">Встреча</h1>
    <div className="panel result"><MeetingResult result={meeting.result} meetingId={id} /></div>
    <section id="transcript" className="panel result" aria-labelledby="transcript-title">
      <h2 id="transcript-title">Исходная расшифровка</h2>
      <p className="transcript-text">{meeting.transcript}</p>
    </section>
  </main>
}
