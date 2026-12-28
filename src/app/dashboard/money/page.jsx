'use client'

import Link from 'next/link'
import { ArrowLeftRight, BarChart3, CalendarRange, CreditCard, Landmark, PieChart, Receipt, Repeat2, Wallet } from 'lucide-react'
import { useAuth } from '../../../context/AuthContext'
import { useFinance, creditOwed } from '../../../context/FinanceContext'
import { usePrivacy } from '../../../context/PrivacyContext'
import { formatCurrency } from '../../../utils/formatters'
import { todayISO } from '../../../lib/creditCard'
import { accountHref } from '../../../lib/links'
import { formatSums } from '../../../lib/invoice'
import { useFinancePosition } from '../../../hooks/useFinancePosition'
import { useWorkSummary } from '../../../hooks/useWorkSummary'
import MoneyByProject from '../../../modules/money/MoneyByProject'
import Attention from '../../../components/dashboard/Attention'
import FinanceOverview from '../../../components/finance/FinanceOverview'
import { Card, PageHeader } from '../../../components/ui'

function AppTile({ href, icon: Icon, label, stat, hint, tone }) {
  return (
    <Link href={href} className="glass-card !p-4 flex flex-col gap-2 transition-transform hover:-translate-y-0.5 active:scale-[0.98]">
      <span className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: 'rgba(var(--accent-rgb),0.1)', color: 'var(--accent)' }}>
        <Icon className="w-4.5 h-4.5" />
      </span>
      <span className="text-sm font-extrabold" style={{ color: 'var(--text-1)' }}>{label}</span>
      {stat && <span className="text-xs font-bold tabular-nums truncate" style={{ color: tone || 'var(--text-2)' }}>{stat}</span>}
      {hint && <span className="text-[11px] truncate" style={{ color: 'var(--text-3)' }}>{hint}</span>}
    </Link>
  )
}

/** The accounting module's front page: where the money stands, the month in charts, and every tool. */
export default function AccountingDashboard() {
  const { user, loading } = useAuth()
  const f = useFinance()
  const { mask } = usePrivacy()
  const { currency, accounts, viewBalances, monthIncome, monthExpense, monthNet, pendingRecurring, recurring, plannedItems } = f
  const m = (v) => mask(formatCurrency(v, currency))

  const { cards, cash, debt, owe, owed, netWorth, budgetTotal, budgetSpent, overBudget, attention } = useFinancePosition()
  const work = useWorkSummary()
  const today = todayISO()

  if (loading || !user) return null

  return (
    <div className="space-y-5 pb-24">
      <PageHeader title="Accounting dashboard" subtitle="Accounts, spending, loans and plans." icon={Wallet} />

      {/* Position */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          ['Cash & bank', m(cash), null, '/dashboard/accounts'],
          ['Card debt', m(debt), debt > 0 ? 'var(--danger)' : null, cards[0] ? accountHref(cards[0].card) : '/dashboard/accounts'],
          ['Net worth', m(netWorth), netWorth >= 0 ? 'var(--success)' : 'var(--danger)', '/dashboard/forecast'],
          ['This month', `${mask(formatCurrency(monthNet, currency))}`, monthNet >= 0 ? 'var(--success)' : 'var(--danger)', '/dashboard/ledger'],
        ].map(([label, value, tone, href]) => (
          <Link key={label} href={href} className="glass-card !p-4 block">
            <p className="text-[10px] font-bold uppercase tracking-widest mb-1" style={{ color: 'var(--text-3)' }}>{label}</p>
            <p className="text-base sm:text-lg font-extrabold tabular-nums truncate" style={{ color: tone || 'var(--text-1)' }}>{value}</p>
          </Link>
        ))}
      </div>

      <Attention items={[...attention, ...work.attention.filter((i) => ['invoices', 'pay'].includes(i.id))]} />

      <FinanceOverview>
      {/* Accounts */}
      <section>
        <p className="mb-2 text-[11px] font-bold uppercase tracking-widest" style={{ color: 'var(--text-3)' }}>Accounts</p>
        <div className="scroll-touch flex gap-3 overflow-x-auto pb-1 -mx-1 px-1">
          {viewBalances.map((a) => {
            const isCard = a.kind === 'credit'
            const led = isCard ? cards.find((c) => c.card.id === a.id)?.ledger : null
            return (
              <Link key={a.id} href={accountHref(a)} className="glass-card !p-4 shrink-0 w-44 flex flex-col gap-1">
                <span className="flex items-center gap-1.5 text-xs font-bold truncate" style={{ color: 'var(--text-2)' }}>
                  {isCard ? <CreditCard className="w-3.5 h-3.5" /> : <Wallet className="w-3.5 h-3.5" />}{a.name}
                </span>
                <span className="text-base font-extrabold tabular-nums truncate" style={{ color: isCard && creditOwed(a.balance) > 0 ? 'var(--danger)' : 'var(--text-1)' }}>
                  {isCard ? m(creditOwed(a.balance)) : m(a.balance)}
                </span>
                <span className="text-[11px] truncate" style={{ color: 'var(--text-3)' }}>
                  {isCard ? (led?.available != null ? `${mask(formatCurrency(Math.max(0, led.available), currency))} available` : 'owed') : 'balance'}
                </span>
              </Link>
            )
          })}
        </div>
      </section>

      <Card as="section" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold" style={{ color: 'var(--text-1)' }}>Money by project</h2>
          <Link href="/dashboard/work" className="inline-flex min-h-[40px] items-center text-sm font-bold" style={{ color: 'var(--accent)' }}>Projects</Link>
        </div>
        <MoneyByProject />
      </Card>

      {/* Apps */}
      <section>
        <p className="mb-2 text-[11px] font-bold uppercase tracking-widest" style={{ color: 'var(--text-3)' }}>Tools</p>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          <AppTile href="/dashboard/ledger" icon={ArrowLeftRight} label="Ledger" stat={`In ${m(monthIncome)} · Out ${m(monthExpense)}`} hint="Every entry, search, import" />
          <AppTile href="/dashboard/accounts" icon={Wallet} label="Accounts" stat={`${accounts.length} account${accounts.length === 1 ? '' : 's'}`} hint="Balances & transfers" />
          <AppTile href="/dashboard/budget" icon={PieChart} label="Budget" stat={budgetTotal ? `${Math.round((budgetSpent / budgetTotal) * 100)}% used` : 'Not set'} tone={overBudget ? 'var(--danger)' : undefined} hint={budgetTotal ? `${m(budgetSpent)} of ${m(budgetTotal)}` : 'Set limits per category'} />
          <AppTile href="/dashboard/loans" icon={Landmark} label="Loans" stat={owe || owed ? `You owe ${m(owe)}` : 'None'} hint={owed ? `Owed to you ${m(owed)}` : 'Borrowed & lent'} />
          <AppTile href="/dashboard/recurring" icon={Repeat2} label="Recurring" stat={`${recurring.filter((r) => r.active).length} active`} hint={pendingRecurring.length ? `${pendingRecurring.length} waiting` : 'Salary, rent, bills'} />
          <AppTile href="/dashboard/forecast" icon={CalendarRange} label="Forecast" stat={`${plannedItems.filter((p) => p.status === 'planned').length} planned`} hint="Cash in the months ahead" />
          <AppTile href="/dashboard/reports" icon={BarChart3} label="Reports" stat="Charts & Excel" hint="Export or import" />
          <AppTile href="/dashboard/invoices?status=unpaid" icon={Receipt} label="Client invoices" stat={work.due.length ? `${mask(formatSums(work.due, currency))} due` : 'Nothing due'} tone={work.overdue.length ? 'var(--danger)' : undefined} hint="Opens in Projects" />
          {cards.map(({ card, ledger }) => (
            <AppTile key={card.id} href={accountHref(card)} icon={CreditCard} label={card.name}
              stat={ledger.current?.remaining ? `Bill ${m(ledger.current.remaining)}` : 'No bill due'}
              tone={ledger.current?.remaining && today > ledger.current.due ? 'var(--danger)' : undefined}
              hint={`Outstanding ${m(ledger.owed)}`} />
          ))}
        </div>
      </section>
      </FinanceOverview>
    </div>
  )
}
