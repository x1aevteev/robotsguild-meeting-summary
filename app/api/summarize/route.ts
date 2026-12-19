import { createHandler } from '../../../lib/api'
import { createLimiter } from '../../../lib/api'
import { randomUUID } from 'node:crypto'
import { makeHistoryCookie, ownerFrom, saveMeeting } from '../../../lib/history'

export const runtime = 'nodejs'
const limit = createLimiter()

export async function POST(request: Request) {
  const existing = ownerFrom(request)
  const owner = existing ?? randomUUID()
  const response = await createHandler({ limit, save: (text, result) => saveMeeting(owner, text, result) })(request)
  if (!existing && response.ok) {
    response.headers.append('Set-Cookie', makeHistoryCookie(request, owner))
  }
  return response
}
