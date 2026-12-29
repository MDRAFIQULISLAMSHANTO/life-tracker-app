'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { ArrowLeftRight, Home, ListPlus, Plus, ScanLine, Sparkles, TrendingDown, TrendingUp } from 'lucide-react'
import { Sheet } from '../ui'
import TransactionForm from '../finance/TransactionForm'
import CaptureSheet from '../ai/CaptureSheet'
import { openAi } from '../chat/openAi'
import { TEAM_ENABLED } from '../../modules/project/fields'
import { isActivePath, moduleFor, moduleItems } from '../../lib/modules'
import { ICONS } from './moduleIcons'

/** Home always comes first, so every module is at most two taps away. */
function tabsFor(current) {
  const items = moduleItems(current)
  const tabs = items.filter((i) => i.tab).map((i) => ({ href: i.path, label: i.short || i.label, Icon: ICONS[i.icon] }))
  const home = { href: '/dashboard', label: 'Home', Icon: Home }
  if (current.id === 'main') return [home, ...tabs]
  return [home, { href: current.home, label: 'Dashboard', Icon: ICONS.dashboard }, ...tabs].slice(0, 5)
}

const ACTIONS = [
  { id: 'chat', label: 'Ask Livio AI', Icon: Sparkles },
  { id: 'ai', label: 'Scan / speak', Icon: ScanLine },
  { id: 'income', label: 'Income', Icon: TrendingUp },
  { id: 'expense', label: 'Expense', Icon: TrendingDown },
  { id: 'transfer', label: 'Transfer', Icon: ArrowLeftRight, navigate: '/dashboard/accounts?transfer=1' },
  ...(TEAM_ENABLED ? [{ id: 'task', label: 'New task', Icon: ListPlus, navigate: '/dashboard/all-work?new=1' }] : []),
]

export default function MobileTabBar() {
  const [open, setOpen] = useState(false)
  const [modal, setModal] = useState(null)
  const router = useRouter()
  const pathname = usePathname()

  // Close the action menu whenever the route changes
  useEffect(() => {
    setOpen(false)
  }, [pathname])

  const handleAction = (action) => {
    setOpen(false)
    if (action.id === 'chat') openAi()
    else if (action.navigate) router.push(action.navigate)
    else setModal(action.id)
  }

  const tabs = tabsFor(moduleFor(pathname))

  return (
    <>
      <Sheet open={modal === 'income'} onClose={() => setModal(null)} title="Add income">
        <TransactionForm type="income" onClose={() => setModal(null)} />
      </Sheet>
      <Sheet open={modal === 'expense'} onClose={() => setModal(null)} title="Add expense">
        <TransactionForm type="expense" onClose={() => setModal(null)} />
      </Sheet>
      {modal === 'ai' && <CaptureSheet open onClose={() => setModal(null)} />}

      {/* Action-menu backdrop */}
      {open && (
        <button
          type="button"
          aria-label="Close quick add"
          className="fixed inset-0 z-40 lg:hidden"
          style={{ background: 'rgba(8,10,16,0.55)' }}
          onClick={() => setOpen(false)}
        />
      )}

      {open && (
        <div
          className="fixed z-50 flex flex-col items-end gap-3 lg:hidden"
          style={{ bottom: 'calc(env(safe-area-inset-bottom) + 9rem)', right: '1.25rem' }}
        >
          {ACTIONS.map((action) => (
            <button
              key={action.id}
              type="button"
              onClick={() => handleAction(action)}
              className="flex min-h-[48px] items-center gap-3 rounded-full px-5 text-[15px] font-bold"
              style={{
                background: 'var(--card-bg)',
                color: 'var(--text-1)',
                boxShadow: '0 4px 16px rgba(8,10,16,0.24)',
              }}
            >
              <action.Icon className="h-4 w-4" strokeWidth={2.2} />
              {action.label}
            </button>
          ))}
        </div>
      )}

      {/* FAB */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="fixed z-50 flex items-center justify-center rounded-full text-white lg:hidden"
        style={{
          width: 54,
          height: 54,
          bottom: 'calc(env(safe-area-inset-bottom) + 4.75rem)',
          right: '1.25rem',
          background: 'var(--accent-fill)',
          boxShadow: '0 4px 16px rgba(8,10,16,0.28)',
        }}
        aria-label={open ? 'Close the add menu' : 'Add'}
        aria-expanded={open}
      >
        <Plus
          className="h-6 w-6"
          strokeWidth={2.5}
          style={{
            transition: 'transform 0.2s ease-out',
            transform: open ? 'rotate(45deg)' : 'none',
          }}
        />
      </button>

      {/* Bottom tab bar */}
      <nav
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-40 lg:hidden print:hidden"
        style={{
          background: 'var(--topbar-bg)',
          backdropFilter: 'var(--blur)',
          WebkitBackdropFilter: 'var(--blur)',
          borderTop: '1px solid var(--card-border)',
          paddingBottom: 'env(safe-area-inset-bottom)',
        }}
      >
        <div className="mx-auto flex max-w-lg items-stretch justify-around">
          {tabs.map(({ href, label, Icon }) => {
            const active = isActivePath(pathname, href)
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? 'page' : undefined}
                className="flex flex-1 flex-col items-center gap-1 py-2.5 transition-transform active:scale-95"
                style={{ color: active ? 'var(--accent)' : 'var(--text-2)', minHeight: 56 }}
              >
                <Icon className="h-5 w-5" strokeWidth={active ? 2.5 : 2} aria-hidden />
                <span className="text-[11px] font-semibold">{label}</span>
              </Link>
            )
          })}
        </div>
      </nav>
    </>
  )
}
