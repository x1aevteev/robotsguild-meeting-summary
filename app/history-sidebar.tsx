'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'

type Meeting = { id: string; created: number; title: string; taskCount: number }

export default function HistorySidebar() {
  const pathname = usePathname()
  const [history, setHistory] = useState<Meeting[]>([])
  const [status, setStatus] = useState('Загружаем историю…')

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
    <aside className="sidebar">
      <Link href="/" className="brand"><span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>Бриф</Link>
      <Link href="/" className="new-meeting">＋ Новая встреча</Link>
      <nav aria-label="История встреч">
        <h2>История встреч</h2>
        {status && <p className="status" aria-live="polite">{status}</p>}
        <ul className="meeting-history">{history.map(item => {
          const href = '/meetings/' + item.id
          return <li key={item.id}><Link href={href} aria-current={pathname === href || pathname.startsWith(href + '/') ? 'location' : undefined}>
            <span>{item.title}</span><small>{new Date(item.created).toLocaleDateString('ru-RU')} · задач: {item.taskCount}</small>
          </Link></li>
        })}</ul>
      </nav>
    </aside>
  )
}
