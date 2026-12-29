'use client'

import { usePathname } from 'next/navigation'
import { ChevronLeft, ChevronRight, Eye, EyeOff, Menu, Moon, Plus, Search as SearchIcon, Sparkles, Sun } from 'lucide-react'
import { useFinance } from '../../context/FinanceContext'
import { useQuickAdd } from '../../context/QuickAddContext'
import { usePrivacy } from '../../context/PrivacyContext'
import { useTheme } from '../../context/ThemeContext'
import { moduleFor } from '../../lib/modules'
import Bell from '../../modules/alerts/Bell'
import { openAi } from '../chat/openAi'
import { Button, IconButton } from '../ui'
import { openSearch } from './Search'

const monthName = (key, month) => new Date(`${key}-01T00:00:00Z`).toLocaleDateString('en', { month, timeZone: 'UTC' })

function MonthPicker() {
  const { ledgerMonthKey, shiftLedgerMonth, setLedgerMonthKey, isCurrentMonth, today } = useFinance()
  const key = ledgerMonthKey || new Date().toISOString().slice(0, 7)
  return (
    <div className="flex min-w-0 items-center">
      <IconButton icon={ChevronLeft} label="Month before" onClick={() => shiftLedgerMonth(-1)} />
      {/* Tap the name to jump to any month: phones show their own month picker */}
      <label className="relative flex min-h-[44px] cursor-pointer items-center justify-center whitespace-nowrap px-1 text-sm font-bold sm:min-w-[130px]" style={{ color: 'var(--text-1)' }} suppressHydrationWarning>
        <span suppressHydrationWarning className="hidden sm:inline">{monthName(key, 'long')}&nbsp;</span>
        <span suppressHydrationWarning className="sm:hidden">{monthName(key, 'short')}&nbsp;</span>
        <span suppressHydrationWarning>{key.slice(0, 4)}</span>
        <input type="month" value={ledgerMonthKey || ''} onChange={(e) => e.target.value && setLedgerMonthKey(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" aria-label="Choose month" />
      </label>
      <IconButton icon={ChevronRight} label="Month after" onClick={() => shiftLedgerMonth(1)} />
      {!isCurrentMonth && today && <span className="hidden sm:inline"><Button variant="ghost" onClick={() => setLedgerMonthKey(today.slice(0, 7))}>This month</Button></span>}
    </div>
  )
}

export default function TopBar({ onMenuClick }) {
  // Projects and invoices aren't filtered by ledger month, so the picker would mislead there.
  const current = moduleFor(usePathname())
  const { openQuickAdd } = useQuickAdd()
  const { theme, toggleTheme } = useTheme()
  const { revealed, toggleRevealed } = usePrivacy()
  return (
    <header className="glass-topbar flex items-center justify-between gap-1 border-b px-1.5 pb-1 pt-[max(0.25rem,env(safe-area-inset-top))] sm:px-4 lg:px-6 lg:pb-2 lg:pt-2 print:hidden" style={{ borderColor: 'var(--card-border)' }}>
      <div className="flex min-w-0 items-center">
        <span className="lg:hidden"><IconButton icon={Menu} label="Open menu" onClick={onMenuClick} /></span>
        {current.id === 'project' ? <span className="truncate px-1 text-sm font-bold" style={{ color: 'var(--text-1)' }}>Projects</span> : <MonthPicker />}
      </div>
      <div className="flex shrink-0 items-center">
        <span className="lg:hidden"><IconButton icon={SearchIcon} label="Search" onClick={openSearch} /></span>
        <span className="hidden sm:inline"><IconButton icon={Sparkles} label="Ask Livio AI" onClick={openAi} /></span>
        <IconButton icon={revealed ? EyeOff : Eye} label={revealed ? 'Hide amounts' : 'Show amounts'} onClick={toggleRevealed} />
        <Bell />
        <span className="hidden sm:inline" suppressHydrationWarning><IconButton icon={theme === 'dark' ? Sun : Moon} label={theme === 'dark' ? 'Light colours' : 'Dark colours'} onClick={toggleTheme} /></span>
        <span className="ml-2 hidden lg:inline"><Button onClick={openQuickAdd}><Plus className="h-4 w-4" /> Income or expense</Button></span>
      </div>
    </header>
  )
}
