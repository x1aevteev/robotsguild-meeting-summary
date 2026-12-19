import { listDemoMeetings, listMeetings, ownerFrom, readMeeting } from '../../../lib/history'

export const runtime = 'nodejs'
const headers = { 'Cache-Control': 'private, no-store' }

export function GET(request: Request) {
  const owner = ownerFrom(request)
  const id = new URL(request.url).searchParams.get('id')
  try {
    if (id !== null) {
      const meeting = readMeeting(owner, id)
      return Response.json(meeting ?? { message: 'Встреча не найдена.' }, { headers, status: meeting ? 200 : 404 })
    }
    return Response.json([...(owner ? listMeetings(owner) : []), ...listDemoMeetings()], { headers })
  } catch {
    return Response.json({ message: 'Не удалось открыть историю.' }, { headers, status: 500 })
  }
}
