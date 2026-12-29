'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { MODULES, moduleFor } from '../../lib/modules'
import { MODULE_ICONS } from './moduleIcons'

/** Main / Accounting / Projects. Each opens that module's dashboard. */
export default function ModuleSwitcher({ onNavigate, className = '' }) {
  const current = moduleFor(usePathname()).id
  return (
    <nav aria-label="Modules" className={`flex gap-1 rounded-xl p-1 ${className}`} style={{ background: 'var(--input-bg)' }}>
      {MODULES.map((m) => {
        const Icon = MODULE_ICONS[m.id]
        const active = m.id === current
        return (
          <Link key={m.id} href={m.home} onClick={onNavigate} aria-current={active ? 'true' : undefined} title={m.title}
            className="flex min-h-[44px] min-w-0 flex-auto flex-row items-center justify-center gap-1.5 rounded-[10px] px-2 lg:flex-col lg:gap-0.5 lg:px-1"
            style={active ? { background: 'var(--pill)', color: 'var(--accent)', boxShadow: '0 1px 2px rgba(20,22,31,0.12)' } : { color: 'var(--text-2)' }}>
            <Icon className="h-4 w-4 shrink-0" aria-hidden />
            <span className="max-w-full truncate text-[13px] font-bold lg:text-xs">{m.label}</span>
          </Link>
        )
      })}
    </nav>
  )
}
