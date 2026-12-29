'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useFinance } from '../../context/FinanceContext'
import { usePrivacy } from '../../context/PrivacyContext'
import { useFinancePosition } from '../../hooks/useFinancePosition'
import { useWorkSummary } from '../../hooks/useWorkSummary'
import { formatSums } from '../../lib/invoice'
import { ledgerHref } from '../../lib/links'
import { formatCurrency } from '../../utils/formatters'
import { useTeamProjects } from '../../modules/project/TeamProjectsContext'
import { MODULE_ICONS } from '../../components/layout/moduleIcons'
import { Card } from '../../components/ui'
import Attention from '../../components/dashboard/Attention'
import DailyQuoteCard from '../../components/dashboard/DailyQuoteCard'
import LifeProgress from '../../components/dashboard/LifeProgress'
import QuickNotes from '../../components/dashboard/QuickNotes'
import TasksCard from '../../components/dashboard/TasksCard'
import TodayEvents from '../../components/dashboard/TodayEvents'

function ModuleCard({ id, title, href, stats, links }) {
  const Icon = MODULE_ICONS[id]
  return (
    <Card as="section" className="flex flex-col gap-4" aria-label={title}>
      <Link href={href} className="flex min-h-[44px] items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl" style={{ background: 'rgba(var(--accent-rgb),0.12)', color: 'var(--accent)' }}><Icon className="h-5 w-5" aria-hidden /></span>
        <span className="flex-1 text-lg font-extrabold" style={{ color: 'var(--text-1)' }}>{title}</span>
        <span className="inline-flex items-center gap-1 text-sm font-bold" style={{ color: 'var(--accent)' }}>Open <ArrowRight className="h-4 w-4" aria-hidden /></span>
      </Link>
      <div className="grid grid-cols-2 gap-2">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className="min-w-0 rounded-xl p-3 hover:opacity-90" style={{ background: 'var(--input-bg)' }}>
            <span className="block text-xs font-semibold" style={{ color: 'var(--text-2)' }}>{s.label}</span>
            <span className="block break-words text-base font-extrabold tabular-nums" style={{ color: s.tone || 'var(--text-1)' }}>{s.value}</span>
          </Link>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {links.map(([label, to]) => (
          <Link key={to} href={to} className="inline-flex min-h-[40px] items-center rounded-xl px-3 text-sm font-bold hover:opacity-80" style={{ border: '1px solid var(--card-border)', color: 'var(--text-1)' }}>{label}</Link>
        ))}
      </div>
    </Card>
  )
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** The way in: today, what needs doing, and a door to each module. */
export default function DashboardPage() {
  const { user, loading } = useAuth()
  const router = useRouter()
  const { currency, ledgerMonthKey, monthIncome, monthExpense, monthNet, isCurrentMonth } = useFinance()
  const { mask } = usePrivacy()
  const position = useFinancePosition()
  const work = useWorkSummary()
  const team = useTeamProjects()

  useEffect(() => {
    if (!loading && !user) router.replace('/login')
  }, [user, loading, router])

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 rounded-2xl animate-pulse" style={{ background: 'var(--accent)' }} />
          <p className="text-sm font-medium" style={{ color: 'var(--text-2)' }}>Loading…</p>
        </div>
      </div>
    )
  }
  if (!user) return null

  const m = (v) => mask(formatCurrency(v, currency))
  const [y, mo] = (ledgerMonthKey || '').split('-').map(Number)
  const monthName = isCurrentMonth ? 'This month' : `${MONTHS[(mo || 1) - 1]} ${y}`
  const savingsRate = monthIncome > 0 ? Math.round((monthNet / monthIncome) * 100) : 0

  return (
    <div className="space-y-5 sm:space-y-6">
      <DailyQuoteCard />

      <Attention items={[...work.attention, ...position.attention]} />

      <div className="grid gap-4 lg:grid-cols-2 lg:gap-5">
        <ModuleCard id="accounting" title="Accounting" href="/dashboard/money"
          stats={[
            { label: 'Cash and bank', value: m(position.cash), href: '/dashboard/accounts' },
            { label: 'Net worth', value: m(position.netWorth), href: '/dashboard/money' },
            { label: `Income · ${monthName}`, value: m(monthIncome), tone: 'var(--success)', href: ledgerHref({ month: ledgerMonthKey, type: 'income' }) },
            { label: `Expense · ${monthName}`, value: m(monthExpense), tone: 'var(--danger)', href: ledgerHref({ month: ledgerMonthKey, type: 'expense' }) },
          ]}
          links={[['Ledger', '/dashboard/ledger'], ['Budget', '/dashboard/budget'], ['Loans', '/dashboard/loans'], ['Reports', '/dashboard/reports']]} />
        <ModuleCard id="project" title="Projects" href="/dashboard/work"
          stats={[
            { label: 'Active projects', value: work.active.length + team.projects.filter((p) => p.status === 'active').length, href: '/dashboard/projects?status=active' },
            { label: 'Open tasks', value: work.openTasks.length + team.myTasks.filter((t) => t.leadId === user?.uid || t.assigneeIds.includes(user?.uid)).length, href: '/dashboard/work#tasks' },
            { label: 'Clients owe you', value: mask(formatSums(work.due, currency)), href: '/dashboard/invoices?status=unpaid' },
            { label: 'Overdue invoices', value: work.overdue.length, tone: work.overdue.length ? 'var(--danger)' : undefined, href: '/dashboard/invoices?status=overdue' },
          ]}
          links={[['All projects', '/dashboard/projects'], ['Invoices', '/dashboard/invoices'], ['Clients', '/dashboard/clients']]} />
      </div>

      <LifeProgress savingsRate={savingsRate} monthName={monthName} />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3 md:gap-5">
        <TodayEvents />
        <TasksCard />
        <QuickNotes />
      </div>
    </div>
  )
}
