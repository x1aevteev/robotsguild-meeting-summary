import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { deleteMeeting, listDemoMeetings, listMeetings, ownerFrom, readMeeting, saveMeeting } from '../lib/history.ts'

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
    assert.equal(deleteMeeting(other, String(row.id)), false)
    assert.deepEqual(readMeeting(owner, String(row.id)), { transcript, result })
    assert.equal(deleteMeeting(owner, String(row.id)), true)
    assert.equal(readMeeting(owner, String(row.id)), null)
    assert.deepEqual(listMeetings(owner), [])
    assert.equal(deleteMeeting(owner, examples[0].id), true)
    assert.equal(readMeeting(owner, examples[0].id), null)
    assert.equal(listDemoMeetings(owner).length, 4)
    assert.equal(listDemoMeetings(other).length, 5)
    assert.equal(readMeeting(other, examples[0].id)?.result.tasks.length, 2)
  } finally {
    if (oldPath === undefined) delete process.env.HISTORY_DB_PATH
    else process.env.HISTORY_DB_PATH = oldPath
  }
})
