'use client'

import { useState } from 'react'

export default function DeleteMeetingButton({ id, compact = false }: { id: string; compact?: boolean }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(false)

  async function remove() {
    if (pending || !window.confirm('Удалить эту встречу из истории?')) return
    setPending(true)
    setError(false)
    try {
      const response = await fetch('/api/history?id=' + encodeURIComponent(id), { method: 'DELETE' })
      if (!response.ok) throw new Error('delete')
      const meetingUrl = '/meetings/' + id
      if (location.pathname === meetingUrl || location.pathname.startsWith(meetingUrl + '/')) {
        location.assign('/')
        return
      }
      window.dispatchEvent(new CustomEvent('brief:deleted', { detail: id }))
      window.dispatchEvent(new Event('brief:history'))
    } catch {
      setError(true)
    } finally { setPending(false) }
  }

  return <div className={compact ? 'meeting-delete compact-delete' : 'meeting-delete'}>
    <button type="button" className="delete-meeting" aria-label="Удалить встречу" title="Удалить встречу"
      disabled={pending} onClick={() => void remove()}>
      <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 7h16m-14 0 1 13h10l1-13M9 7V4h6v3m-5 4v5m4-5v5" /></svg>
      {!compact && (pending ? 'Удаляем…' : 'Удалить встречу')}
    </button>
    {error && <span className="error delete-error" role="alert">Не удалось удалить встречу.</span>}
  </div>
}
