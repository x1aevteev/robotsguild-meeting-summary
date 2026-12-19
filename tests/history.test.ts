import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { listDemoMeetings, listMeetings, ownerFrom, readMeeting, saveMeeting } from '../lib/history.ts'

test('SQLite history preserves transcript and tasks and isolates browser owners', () => {
  const owner = randomUUID()
  const other = randomUUID()
  const transcript = '  Аня подготовит макет к среде.  '
  const result = { summary: 'Договорились о подготовке макета.', tasks: [
    { task: 'Подготовить макет', owner: 'Аня', deadline: 'к среде' },
  ] }
  const oldPath = process.env.HISTORY_DB_PATH
  process.env.HISTORY_DB_PATH = ':memory:'
  try {
    saveMeeting(owner, transcript, result)
    const [row] = listMeetings(owner)
    assert.equal(row.taskCount, 1)
    assert.deepEqual(readMeeting(owner, String(row.id)), { transcript, result })
    assert.deepEqual(listMeetings(other), [])
    assert.equal(readMeeting(other, String(row.id)), null)
    const examples = listDemoMeetings()
    assert.equal(examples.length, 5)
    assert.deepEqual(listDemoMeetings(), examples)
    assert.equal(readMeeting(null, examples[0].id)?.result.tasks.length, 2)
    assert.deepEqual(listMeetings(other), [])
    assert.equal(ownerFrom(new Request('http://localhost', { headers: { Cookie: 'brief_history=' + owner } })), owner)
  } finally {
    if (oldPath === undefined) delete process.env.HISTORY_DB_PATH
    else process.env.HISTORY_DB_PATH = oldPath
  }
})
