import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { Summary } from './summary.ts'
import { demoMeetings } from './demo-meetings.ts'

export const historyCookie = 'brief_history'
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
let db: DatabaseSync | undefined
const demoOwner = 'public-demo'
let demosSeeded = false

export function validOwner(value: string | undefined) {
  return value && uuid.test(value) ? value : null
}

function database() {
  if (db) return db
  const target = process.env.HISTORY_DB_PATH || 'data/history.sqlite'
  const file = target === ':memory:' ? target : resolve(target)
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
  const connection = new DatabaseSync(file)
  connection.exec(`
    PRAGMA busy_timeout = 3000;
    CREATE TABLE IF NOT EXISTS meetings (
      id TEXT PRIMARY KEY, owner TEXT NOT NULL, created INTEGER NOT NULL,
      transcript TEXT NOT NULL, summary TEXT NOT NULL, tasks TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS meetings_owner ON meetings (owner, created DESC);
    CREATE TABLE IF NOT EXISTS hidden_demo_meetings (
      owner TEXT NOT NULL, meeting_id TEXT NOT NULL, PRIMARY KEY (owner, meeting_id)
    );
  `)
  db = connection
  return db
}

export function ownerFrom(request: Request) {
  const cookie = (request.headers.get('cookie') || '').split(';')
    .map(part => part.trim()).find(part => part.startsWith(historyCookie + '='))
  const value = cookie?.slice(historyCookie.length + 1)
  return validOwner(value)
}

export function makeHistoryCookie(request: Request, owner: string) {
  const secure = new URL(request.url).protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https'
  return `${historyCookie}=${owner}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${secure ? '; Secure' : ''}`
}

export function saveMeeting(owner: string, transcript: string, result: Summary) {
  const id = randomUUID()
  database().prepare('INSERT INTO meetings VALUES (?, ?, ?, ?, ?, ?)')
    .run(id, owner, Date.now(), transcript, result.summary, JSON.stringify(result.tasks))
  return id
}

export function listMeetings(owner: string) {
  return database().prepare(`SELECT id, created, substr(summary, 1, 120) AS title,
    json_array_length(tasks) AS taskCount FROM meetings WHERE owner = ?
    ORDER BY created DESC, rowid DESC LIMIT 50`).all(owner)
}

export function listDemoMeetings(owner?: string | null) {
  const insert = demosSeeded ? undefined : database().prepare('INSERT OR IGNORE INTO meetings VALUES (?, ?, ?, ?, ?, ?)')
  const rows = demoMeetings.map(({ title, transcript, result }, index) => {
    const id = 'd0000000-0000-4000-8000-' + String(index + 1).padStart(12, '0')
    insert?.run(id, demoOwner, 0, transcript, result.summary, JSON.stringify(result.tasks))
    return { id, title, created: 0, taskCount: result.tasks.length, demo: true }
  })
  demosSeeded = true
  if (!owner) return rows
  const hidden = new Set(database().prepare('SELECT meeting_id FROM hidden_demo_meetings WHERE owner = ?')
    .all(owner).map(row => row.meeting_id))
  return rows.filter(row => !hidden.has(row.id))
}

export function readMeeting(owner: string | null, id: string) {
  if (!uuid.test(id)) return null
  if (!demosSeeded) listDemoMeetings()
  const row = database().prepare(`SELECT transcript, summary, tasks FROM meetings WHERE id = ? AND
    (owner = ? OR (owner = ? AND NOT EXISTS (
      SELECT 1 FROM hidden_demo_meetings WHERE owner = ? AND meeting_id = meetings.id
    )))`).get(id, owner, demoOwner, owner)
  return row ? { transcript: String(row.transcript), result: { summary: String(row.summary), tasks: JSON.parse(String(row.tasks)) } as Summary } : null
}

export function deleteMeeting(owner: string, id: string) {
  if (!uuid.test(id)) return false
  if (!demosSeeded) listDemoMeetings()
  const connection = database()
  if (connection.prepare('DELETE FROM meetings WHERE id = ? AND owner = ?').run(id, owner).changes) return true
  if (!connection.prepare('SELECT 1 FROM meetings WHERE id = ? AND owner = ?').get(id, demoOwner)) return false
  connection.prepare('INSERT OR IGNORE INTO hidden_demo_meetings VALUES (?, ?)').run(owner, id)
  return true
}
