import { createHandler } from '../../../lib/api'
import { createLimiter } from '../../../lib/api'
import { randomUUID } from 'node:crypto'
import { historyCookie, ownerFrom, saveMeeting } from '../../../lib/history'

export const runtime = 'nodejs'
const limit = createLimiter()

export async function POST(request: Request) {
  const existing = ownerFrom(request)
  const owner = existing ?? randomUUID()
  const response = await createHandler({ limit, save: (text, result) => saveMeeting(owner, text, result) })(request)
  if (!existing && response.ok) {
    const secure = new URL(request.url).protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https'
    response.headers.append('Set-Cookie',
      `${historyCookie}=${owner}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${secure ? '; Secure' : ''}`)
  }
  return response
}
