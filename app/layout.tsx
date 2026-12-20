import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import './globals.css'
import HistorySidebar from './history-sidebar'

export const metadata: Metadata = {
  title: 'Бриф — резюме встречи',
  description: 'Превратите текст встречи в краткое резюме и список задач.',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="ru"><body><div className="workspace">
    <HistorySidebar />
    <div className="workspace-content">
      {children}
      <footer className="site-footer">
        <span>© 2026 Артём Евтеев</span>
        <a href="https://github.com/x1aevteev">@x1aevteev</a>
        <a href="mailto:x1aevteev@gmail.com">x1aevteev@gmail.com</a>
        <span>All rights reserved.</span>
      </footer>
    </div>
  </div></body></html>
}
