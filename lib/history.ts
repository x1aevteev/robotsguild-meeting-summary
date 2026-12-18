import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { Summary } from './summary.ts'

export const historyCookie = 'brief_history'
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
let db: DatabaseSync | undefined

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

export function readMeeting(owner: string, id: string) {
  if (!uuid.test(id)) return null
  const row = database().prepare('SELECT transcript, summary, tasks FROM meetings WHERE owner = ? AND id = ?')
    .get(owner, id)
  return row ? { transcript: String(row.transcript), result: { summary: String(row.summary), tasks: JSON.parse(String(row.tasks)) } as Summary } : null
}
