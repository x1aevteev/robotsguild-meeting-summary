import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import './globals.css'
import HistorySidebar from './history-sidebar'

export const metadata: Metadata = {
  title: 'Бриф — резюме встречи',
  description: 'Превратите текст встречи в краткое резюме и список задач.',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="ru"><body><div className="workspace"><HistorySidebar /><div className="workspace-content">{children}</div></div></body></html>
}
