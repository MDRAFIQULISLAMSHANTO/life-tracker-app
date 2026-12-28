'use client'

import { useMemo } from 'react'
import Link from 'next/link'
import {
  ArrowLeftRight, BarChart3, CalendarRange, ChevronRight, CreditCard, FolderKanban, Landmark, PieChart, Receipt, Repeat2, Users, Wallet,
} from 'lucide-react'
import { useAuth } from '../../../context/AuthContext'
import { useFinance, creditOwed, loanOutstanding } from '../../../context/FinanceContext'
import { useWork } from '../../../context/WorkContext'
import { usePrivacy } from '../../../context/PrivacyContext'
import { formatCurrency } from '../../../utils/formatters'
import { buildCardLedger, daysBetween, todayISO } from '../../../lib/creditCard'
import { accountHref } from '../../../lib/links'
import { formatSums, invoiceStatus, invoiceTotals } from '../../../lib/invoice'
import { PageHeader } from '../../../components/ui'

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

/**
 * Every money tool in one place — the mobile "Money" tab lands here, so
 * accounts, cards, budget, loans and planning are one tap away instead of
 * buried in the side menu.
 */
export default function MoneyHub() {
  const { user, loading } = useAuth()
  const f = useFinance()
  const { mask } = usePrivacy()
  const { projects, invoices, clients } = useWork()
  const { currency, accounts, viewBalances, transactions, cardEmis, loans, budgetRowsFull, monthIncome, monthExpense, monthNet, pendingRecurring, recurring, plannedItems, ledgerMonthKey } = f
  const m = (v) => mask(formatCurrency(v, currency))

  const byId = useMemo(() => Object.fromEntries(accounts.map((a) => [a.id, a])), [accounts])
  const cards = useMemo(() => accounts.filter((a) => a.kind === 'credit').map((c) => ({
    card: c, ledger: buildCardLedger(c, transactions, cardEmis.filter((e) => e.cardId === c.id), byId),
  })), [accounts, transactions, cardEmis, byId])

  const cash = viewBalances.filter((a) => a.kind !== 'credit').reduce((s, a) => s + a.balance, 0)
  const debt = viewBalances.filter((a) => a.kind === 'credit').reduce((s, a) => s + creditOwed(a.balance), 0)
  const owe = loans.filter((l) => l.direction !== 'lent').reduce((s, l) => s + Math.max(0, loanOutstanding(l)), 0)
  const owed = loans.filter((l) => l.direction === 'lent').reduce((s, l) => s + Math.max(0, loanOutstanding(l)), 0)
  const budgeted = budgetRowsFull.filter((r) => r.budget > 0)
  const budgetTotal = budgeted.reduce((s, r) => s + r.budget, 0)
  const budgetSpent = budgeted.reduce((s, r) => s + r.spent, 0)
  const overBudget = budgeted.filter((r) => r.spent > r.budget).length
  const nextBill = cards.map((c) => c.ledger.current).filter((s) => s && s.remaining > 0).sort((a, b) => a.due.localeCompare(b.due))[0]
  const today = todayISO()
  const unpaid = invoices.map((i) => ({ status: invoiceStatus(i, today), currency: i.currency, amount: invoiceTotals(i).balance }))
    .filter((i) => ['sent', 'partial', 'overdue'].includes(i.status))
  const overdueInvoices = unpaid.filter((i) => i.status === 'overdue')
  const activeProjects = projects.filter((p) => p.status === 'active').length

  if (loading || !user) return null

  return (
    <div className="space-y-5 pb-24">
      <PageHeader title="Money" subtitle={`Everything financial · ${ledgerMonthKey}`} icon={Wallet} />

      {/* Position */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          ['Cash & bank', m(cash), null, '/dashboard/accounts'],
          ['Card debt', m(debt), debt > 0 ? 'var(--danger)' : null, cards[0] ? accountHref(cards[0].card) : '/dashboard/accounts'],
          ['Net worth', m(cash - debt - owe + owed), cash - debt - owe + owed >= 0 ? 'var(--success)' : 'var(--danger)', '/dashboard/forecast'],
          ['This month', `${mask(formatCurrency(monthNet, currency))}`, monthNet >= 0 ? 'var(--success)' : 'var(--danger)', '/dashboard/ledger'],
        ].map(([label, value, tone, href]) => (
          <Link key={label} href={href} className="glass-card !p-4 block">
            <p className="text-[10px] font-bold uppercase tracking-widest mb-1" style={{ color: 'var(--text-3)' }}>{label}</p>
            <p className="text-base sm:text-lg font-extrabold tabular-nums truncate" style={{ color: tone || 'var(--text-1)' }}>{value}</p>
          </Link>
        ))}
      </div>

      {/* Needs attention */}
      {(nextBill || pendingRecurring.length > 0 || overBudget > 0 || overdueInvoices.length > 0) && (
        <div className="flex flex-col gap-2">
          {overdueInvoices.length > 0 && (
            <Link href="/dashboard/invoices" className="flex items-center gap-3 rounded-2xl px-4 py-3" style={{ background: 'var(--input-bg)', border: '1px solid var(--card-border)' }}>
              <Receipt className="w-4 h-4 shrink-0" style={{ color: 'var(--danger)' }} />
              <span className="flex-1 text-sm" style={{ color: 'var(--text-1)' }}>{overdueInvoices.length} invoice{overdueInvoices.length === 1 ? ' is' : 's are'} overdue: {mask(formatSums(overdueInvoices, currency))}</span>
              <ChevronRight className="w-4 h-4 opacity-50" />
            </Link>
          )}
          {nextBill && (() => {
            const c = cards.find((x) => x.ledger.current === nextBill)
            const d = daysBetween(today, nextBill.due)
            return (
              <Link href={accountHref(c.card)} className="flex items-center gap-3 rounded-2xl px-4 py-3" style={{ background: d < 0 ? 'color-mix(in srgb, var(--danger) 10%, transparent)' : 'var(--input-bg)', border: '1px solid var(--card-border)' }}>
                <CreditCard className="w-4 h-4 shrink-0" style={{ color: d < 0 ? 'var(--danger)' : 'var(--accent)' }} />
                <span className="flex-1 text-sm" style={{ color: 'var(--text-1)' }}>
                  <strong>{c.card.name}</strong> bill {m(nextBill.remaining)} {d < 0 ? `was due ${-d} days ago` : d === 0 ? 'is due today' : `due in ${d} days`}
                </span>
                <ChevronRight className="w-4 h-4 opacity-50" />
              </Link>
            )
          })()}
          {pendingRecurring.length > 0 && (
            <Link href="/dashboard/recurring" className="flex items-center gap-3 rounded-2xl px-4 py-3" style={{ background: 'var(--input-bg)', border: '1px solid var(--card-border)' }}>
              <Repeat2 className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
              <span className="flex-1 text-sm" style={{ color: 'var(--text-1)' }}>{pendingRecurring.length} recurring entr{pendingRecurring.length === 1 ? 'y' : 'ies'} waiting for approval</span>
              <ChevronRight className="w-4 h-4 opacity-50" />
            </Link>
          )}
          {overBudget > 0 && (
            <Link href="/dashboard/budget" className="flex items-center gap-3 rounded-2xl px-4 py-3" style={{ background: 'var(--input-bg)', border: '1px solid var(--card-border)' }}>
              <PieChart className="w-4 h-4 shrink-0" style={{ color: 'var(--danger)' }} />
              <span className="flex-1 text-sm" style={{ color: 'var(--text-1)' }}>{overBudget} categor{overBudget === 1 ? 'y is' : 'ies are'} over budget</span>
              <ChevronRight className="w-4 h-4 opacity-50" />
            </Link>
          )}
        </div>
      )}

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
          <AppTile href="/dashboard/projects" icon={FolderKanban} label="Projects" stat={`${activeProjects} active`} hint="Client work & tasks" />
          <AppTile href="/dashboard/invoices" icon={Receipt} label="Invoices" stat={unpaid.length ? `${mask(formatSums(unpaid, currency))} due` : 'Nothing due'} tone={overdueInvoices.length ? 'var(--danger)' : undefined} hint="Bill and get paid" />
          <AppTile href="/dashboard/clients" icon={Users} label="Clients" stat={`${clients.length} client${clients.length === 1 ? '' : 's'}`} hint="Contacts & who owes" />
          {cards.map(({ card, ledger }) => (
            <AppTile key={card.id} href={accountHref(card)} icon={CreditCard} label={card.name}
              stat={ledger.current?.remaining ? `Bill ${m(ledger.current.remaining)}` : 'No bill due'}
              tone={ledger.current?.remaining && today > ledger.current.due ? 'var(--danger)' : undefined}
              hint={`Outstanding ${m(ledger.owed)}`} />
          ))}
        </div>
      </section>
    </div>
  )
}
