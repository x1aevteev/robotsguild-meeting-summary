import { randomUUID } from 'node:crypto'
import { deleteMeeting, listDemoMeetings, listMeetings, makeHistoryCookie, ownerFrom, readMeeting } from '../../../lib/history'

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
    return Response.json([...(owner ? listMeetings(owner) : []), ...listDemoMeetings(owner)], { headers })
  } catch {
    return Response.json({ message: 'Не удалось открыть историю.' }, { headers, status: 500 })
  }
}

export function DELETE(request: Request) {
  const id = new URL(request.url).searchParams.get('id')
  const existing = ownerFrom(request)
  const owner = existing ?? randomUUID()
  try {
    if (!id || !deleteMeeting(owner, id)) {
      return Response.json({ message: 'Встреча не найдена.' }, { headers, status: 404 })
    }
    const response = new Response(null, { headers, status: 204 })
    if (!existing) response.headers.append('Set-Cookie', makeHistoryCookie(request, owner))
    return response
  } catch {
    return Response.json({ message: 'Не удалось удалить встречу.' }, { headers, status: 500 })
  }
}
