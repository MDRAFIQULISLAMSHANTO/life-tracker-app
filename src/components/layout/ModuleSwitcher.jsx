'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { MODULES, moduleFor } from '../../lib/modules'
import { MODULE_ICONS } from './moduleIcons'

/** Main / Accounting / Projects. Each opens that module's dashboard. */
export default function ModuleSwitcher({ onNavigate, className = '' }) {
  const current = moduleFor(usePathname()).id
  return (
    <nav aria-label="Modules" className={`flex gap-1 rounded-2xl p-1 ${className}`} style={{ background: 'var(--input-bg)', border: '1px solid var(--card-border)' }}>
      {MODULES.map((m) => {
        const Icon = MODULE_ICONS[m.id]
        const active = m.id === current
        return (
          <Link key={m.id} href={m.home} onClick={onNavigate} aria-current={active ? 'true' : undefined} title={m.title}
            className="flex min-h-[48px] min-w-0 flex-auto flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 transition-transform active:scale-[0.97]"
            style={{ background: active ? 'var(--card-bg)' : 'transparent', color: active ? 'var(--accent)' : 'var(--text-2)', boxShadow: active ? 'var(--card-shadow)' : 'none' }}>
            <Icon className="h-4 w-4" aria-hidden />
            <span className="max-w-full truncate text-[11px] font-bold">{m.label}</span>
          </Link>
        )
      })}
    </nav>
  )
}
