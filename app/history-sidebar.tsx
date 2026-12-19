'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import DeleteMeetingButton from './delete-meeting-button'

type Meeting = { id: string; created: number; title: string; taskCount: number; demo?: boolean }

export default function HistorySidebar() {
  const pathname = usePathname()
  const [history, setHistory] = useState<Meeting[]>([])
  const [status, setStatus] = useState('Загружаем историю…')
  const [historyOpen, setHistoryOpen] = useState(false)

  useEffect(() => {
    let active = true
    async function refresh() {
      try {
        const response = await fetch('/api/history', { cache: 'no-store' })
        if (!response.ok) throw new Error('history')
        const items: Meeting[] = await response.json()
        if (active) { setHistory(items); setStatus(items.length ? '' : 'Здесь будут обработанные встречи.') }
      } catch {
        if (active) setStatus('Не удалось загрузить историю.')
      }
    }
    void refresh()
    window.addEventListener('brief:history', refresh)
    return () => { active = false; window.removeEventListener('brief:history', refresh) }
  }, [pathname])

  return (
    <aside className="sidebar" data-history-open={historyOpen}>
      <a href="/" className="brand"><span className="brand-mark" aria-hidden="true"><i /><i /><i /></span><span>Бриф<small>Резюме встреч</small></span></a>
      <div className="sidebar-actions">
        <a href="/" className="new-meeting"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" /></svg>Новая встреча</a>
        <button type="button" className="history-toggle" aria-expanded={historyOpen} aria-controls="meeting-navigation"
          onClick={() => setHistoryOpen(value => !value)}>История <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6" /></svg></button>
      </div>
      <nav id="meeting-navigation" aria-label="История встреч">
        <div className="history-heading"><h2>История встреч</h2>{history.length > 0 && <span className="history-count">{history.length}</span>}</div>
        {status && <p className="history-empty" aria-live="polite">{status}</p>}
        <ul className="meeting-history">{history.map(item => {
          const href = '/meetings/' + item.id
          return <li key={item.id}><Link href={href} onClick={() => setHistoryOpen(false)} aria-current={pathname === href || pathname.startsWith(href + '/') ? 'location' : undefined}>
            <svg className="history-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10Zm0 0v7h7M8 14h8m-8 3h6" /></svg>
            <span className="history-entry">
              <span className="history-title">{item.title}</span>
              <small>{!item.demo && `${new Date(item.created).toLocaleDateString('ru-RU')} · `}задач: {item.taskCount}</small>
            </span>
          </Link><DeleteMeetingButton id={item.id} compact /></li>
        })}</ul>
      </nav>
    </aside>
  )
}
