'use client'

import { usePathname, useRouter } from 'next/navigation'
import { ChevronLeft, ChevronRight, Plus, Eye, EyeOff, Menu, Sun, Moon, Cloud, LayoutDashboard } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useFinance } from '../../context/FinanceContext'
import { getCurrencySymbol } from '../../utils/formatters'
import { useQuickAdd } from '../../context/QuickAddContext'
import { usePrivacy } from '../../context/PrivacyContext'
import { useTheme } from '../../context/ThemeContext'
import { moduleFor } from '../../lib/modules'
import Bell from '../../modules/alerts/Bell'
import Logo from '../common/Logo'

function TopBar({ onMenuClick }) {
  const router = useRouter()
  // Projects and invoices aren't filtered by ledger month, so the picker would mislead there.
  const showMonth = moduleFor(usePathname()).id !== 'project'
  const { user } = useAuth()
  const { currency, ledgerMonthKey, shiftLedgerMonth, setLedgerMonthKey, isCurrentMonth, today } = useFinance()
  const { openQuickAdd } = useQuickAdd()
  const { theme, toggleTheme } = useTheme()
  const { revealed, toggleRevealed } = usePrivacy()

  const monthNames = [
    'January','February','March','April','May','June',
    'July','August','September','October','November','December'
  ]

  const [y, m] = (ledgerMonthKey || '').split('-').map(Number)
  const labelMonth = Number.isFinite(m) ? m - 1 : new Date().getMonth()
  const labelYear = Number.isFinite(y) ? y : new Date().getFullYear()

  return (
    <header
      className="glass-topbar border-b px-3 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-4 sm:py-3.5 lg:px-6"
      style={{ borderColor: 'var(--card-border)' }}
    >
      <div className="flex items-center justify-between gap-2 sm:gap-4">
        {/* Left */}
        <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
          <button
            onClick={onMenuClick}
            className="flex-shrink-0 rounded-xl p-2 transition-colors lg:hidden"
            style={{ color: 'var(--text-2)' }}
          >
            <Menu className="h-5 w-5" />
          </button>

          {!showMonth && <span className="truncate text-sm font-extrabold" style={{ color: 'var(--text-1)' }}>Projects</span>}

          {/* Month selector */}
          {showMonth && <div className="flex items-center gap-1 px-2 py-1.5 rounded-xl" style={{ background: 'var(--input-bg)', border: '1px solid var(--card-border)' }}>
            <button
              onClick={() => shiftLedgerMonth(-1)}
              className="rounded-lg p-1 transition-colors hover:opacity-70"
              style={{ color: 'var(--text-2)' }}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            {/* Tap the label to jump to any month; the native picker is a month grid on phones. */}
            <label className="relative min-w-[80px] sm:min-w-[120px] text-center text-xs font-bold tracking-tight cursor-pointer" style={{ color: 'var(--text-1)' }}>
              <span suppressHydrationWarning className="hidden sm:inline">{monthNames[labelMonth]}</span>
              <span suppressHydrationWarning className="sm:hidden">{monthNames[labelMonth].slice(0, 3)}</span>
              {' '}{labelYear}
              <input
                type="month"
                value={ledgerMonthKey || ''}
                onChange={(e) => e.target.value && setLedgerMonthKey(e.target.value)}
                className="absolute inset-0 opacity-0 cursor-pointer"
                aria-label="Choose month"
              />
            </label>
            <button
              onClick={() => shiftLedgerMonth(1)}
              className="rounded-lg p-1 transition-colors hover:opacity-70"
              style={{ color: 'var(--text-2)' }}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>}
          {showMonth && !isCurrentMonth && today && (
            <button type="button" onClick={() => setLedgerMonthKey(today.slice(0, 7))}
              className="hidden flex-shrink-0 rounded-lg px-2 py-1 text-[11px] font-bold min-[380px]:block"
              style={{ background: 'rgba(var(--accent-rgb),0.1)', color: 'var(--accent)' }}>
              Today
            </button>
          )}
        </div>

        {/* Right */}
        <div className="flex items-center gap-2 flex-shrink-0">
          {user && (
            <div
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold"
              style={{ background: 'rgba(var(--accent-rgb),0.1)', color: 'var(--accent)', border: '1px solid rgba(var(--accent-rgb),0.2)' }}
            >
              <Cloud className="w-3.5 h-3.5" />
              <span>Synced</span>
            </div>
          )}

          {/* Currency — hidden on the narrowest phones, where the row gets tight */}
          <div
            className="hidden sm:flex items-center px-3 py-1.5 rounded-xl text-xs font-bold tabular-nums"
            style={{ background: 'var(--input-bg)', border: '1px solid var(--card-border)', color: 'var(--text-1)' }}
          >
            {getCurrencySymbol(currency)}
          </div>

          {/* Dashboard button — the mobile tab bar already has Home */}
          <button
            onClick={() => router.push('/dashboard')}
            className="hidden lg:flex items-center justify-center w-9 h-9 rounded-xl transition-all"
            style={{ background: 'var(--input-bg)', border: '1px solid var(--card-border)', color: 'var(--text-2)' }}
            aria-label="Go to dashboard"
          >
            <LayoutDashboard className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={toggleRevealed}
            className="flex items-center justify-center w-9 h-9 rounded-xl"
            style={{ background: 'var(--input-bg)', border: '1px solid var(--card-border)', color: 'var(--text-2)' }}
            aria-label={revealed ? 'Hide amounts' : 'Show amounts'}
          >
            {revealed ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>

          <Bell />

          {/* Theme toggle: in Settings on phones, where this row has no room for it */}
          <button
            onClick={toggleTheme}
            className="hidden sm:flex items-center justify-center w-9 h-9 rounded-xl transition-all"
            style={{ background: 'var(--input-bg)', border: '1px solid var(--card-border)', color: 'var(--text-2)' }}
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {/* Quick add */}
          <button
            onClick={openQuickAdd}
            className="accent-btn hidden lg:flex items-center justify-center w-9 h-9"
            aria-label="Quick add"
          >
            <Plus className="w-4 h-4" />
          </button>

          {/* Logo → Settings (mobile only; desktop sees sidebar logo) */}
          <button
            onClick={() => router.push('/dashboard/settings')}
            className="flex items-center justify-center lg:hidden transition-opacity hover:opacity-70 active:scale-95"
            aria-label="Go to settings"
            title={user?.email || 'Settings'}
          >
            <Logo height={38} />
          </button>
        </div>
      </div>
    </header>
  )
}

export default TopBar
