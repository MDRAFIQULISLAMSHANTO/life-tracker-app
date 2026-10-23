'use client'

import { Suspense, useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { accountHref, ledgerHref } from '../../../lib/links'
import Link from 'next/link'
import { ArrowDownCircle, ArrowUpCircle, ArrowLeftRight, X, CreditCard, Building2, ChevronRight } from 'lucide-react'
import { useAuth } from '../../../context/AuthContext'
import { useFinance, creditOwed } from '../../../context/FinanceContext'
import { formatCurrency } from '../../../utils/formatters'
import AccountBalanceChart from '../../../components/charts/AccountBalanceChart'
import TransactionEditSheet from '../../../components/finance/TransactionEditSheet'
import { SegmentedControl } from '../../../components/ui'
import MonthlyTrendChart from '../../../components/charts/MonthlyTrendChart'

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** Money into and out of one account per month — transfers included, they move this account. */
function accountFlow(transactions, accountId, endMonthKey, count = 6) {
  const [ey, em] = endMonthKey.split('-').map(Number)
  const now = new Date(ey, em - 1, 1)
  const rows = Array.from({ length: count }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - count + 1 + i, 1)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    return { key, label: MONTH_SHORT[d.getMonth()], fullLabel: `${MONTH_SHORT[d.getMonth()]} ${d.getFullYear()}`, income: 0, expense: 0 }
  })
  const byKey = new Map(rows.map((r) => [r.key, r]))
  transactions.forEach((t) => {
    if (t.accountId !== accountId) return
    const r = byKey.get(String(t.date || '').slice(0, 7))
    if (!r) return
    if (t.type === 'expense') r.expense += Number(t.amount || 0)
    else r.income += Number(t.amount || 0)
  })
  return rows
}

const CARD_GRADIENTS = [
  'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
  'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)',
  'linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)',
  'linear-gradient(135deg, #43e97b 0%, #38f9d7 100%)',
  'linear-gradient(135deg, #fa709a 0%, #fee140 100%)',
  'linear-gradient(135deg, #a18cd1 0%, #fbc2eb 100%)',
]

const CREDIT_GRADIENT = 'linear-gradient(135deg, #1f2937 0%, #374151 55%, #4b5563 100%)'

/** Balances at the end of `asOf` (YYYY-MM-DD), or today's when it's omitted. */
function computeBalances({ accounts, transactions, asOf }) {
  const b = {}
  accounts.forEach((a) => { b[a.id] = Number(a.startingBalance || 0) })
  transactions.forEach((t) => {
    if (!t.accountId || b[t.accountId] === undefined) return
    if (asOf && t.date > asOf) return
    const amt = Number(t.amount || 0)
    if (t.type === 'expense') b[t.accountId] -= amt
    else b[t.accountId] += amt
  })
  return b
}

// useSearchParams needs a Suspense boundary on a statically rendered route.
export default function AccountsPage() {
  return (
    <Suspense fallback={null}>
      <Accounts />
    </Suspense>
  )
}

function Accounts() {
  const router = useRouter()
  const params = useSearchParams()
  const { user, loading } = useAuth()
  const { currency, accounts, transactions, transferFunds, ledgerMonthKey, monthEnd, isPastMonth } = useFinance()
  const [txScope, setTxScope] = useState('month')

  // Follow the month in the top bar: a past month shows balances as they stood at its end.
  const balances = useMemo(
    () => computeBalances({ accounts, transactions, asOf: isPastMonth ? monthEnd : undefined }),
    [accounts, transactions, isPastMonth, monthEnd]
  )
  const total = useMemo(() => Object.values(balances).reduce((s, v) => s + Number(v || 0), 0), [balances])

  const [active, setActive] = useState(() => params.get('acc') || accounts[0]?.id || '')
  // Accounts load after mount; follow the link's account, or fall back to the first.
  // "Transfer" from the + menu lands here with the form already open.
  const wantTransfer = params.get('transfer') === '1'
  useEffect(() => {
    if (!wantTransfer || accounts.length < 2) return
    setFromId(accounts[0].id)
    setToId(accounts[1].id)
    setTransferOpen(true)
    router.replace('/dashboard/accounts', { scroll: false })
  }, [wantTransfer, accounts.length]) // eslint-disable-line react-hooks/exhaustive-deps
  const accParam = params.get('acc')
  useEffect(() => {
    if (accParam && accounts.some((a) => a.id === accParam)) setActive(accParam)
    else if (!accounts.some((a) => a.id === active) && accounts[0]) setActive(accounts[0].id)
  }, [accParam, accounts]) // eslint-disable-line react-hooks/exhaustive-deps
  const [editTx, setEditTx] = useState(null)
  const [transferOpen, setTransferOpen] = useState(false)
  const [fromId, setFromId] = useState(() => accounts[0]?.id || '')
  const [toId, setToId] = useState(() => accounts[1]?.id || accounts[0]?.id || '')
  const [transferAmt, setTransferAmt] = useState('')
  const [transferNote, setTransferNote] = useState('')
  const [transferDate, setTransferDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [transferMsg, setTransferMsg] = useState('')

  const activeTx = useMemo(() =>
    transactions
      .filter((t) => t.accountId === active && (txScope === 'all' || String(t.date || '').slice(0, 7) === ledgerMonthKey))
      .sort((a, b) => String(b.date).localeCompare(String(a.date))),
    [transactions, active, txScope, ledgerMonthKey]
  )

  const activeAccount = accounts.find((a) => a.id === active)
  const flow = useMemo(() => accountFlow(transactions, active, ledgerMonthKey), [transactions, active, ledgerMonthKey])
  const assets = useMemo(() => accounts.filter((a) => a.kind !== 'credit').reduce((s, a) => s + Number(balances[a.id] || 0), 0), [accounts, balances])
  const debt = useMemo(() => accounts.filter((a) => a.kind === 'credit').reduce((s, a) => s + creditOwed(balances[a.id]), 0), [accounts, balances])

  const handleTransfer = (e) => {
    e.preventDefault()
    if (fromId === toId) { setTransferMsg('Cannot transfer to same account.'); return }
    const amt = parseFloat(transferAmt)
    if (!amt || amt <= 0) { setTransferMsg('Invalid amount.'); return }

    const r = transferFunds({ fromId, toId, amount: amt, date: transferDate, note: transferNote || undefined })
    if (!r.ok) { setTransferMsg(r.error || 'Transfer failed.'); return }

    setTransferAmt(''); setTransferNote(''); setTransferMsg('')
    setTransferOpen(false)
  }

  if (loading) return <div className="text-sm" style={{ color: 'var(--text-2)' }}>Loading…</div>
  if (!user) return null

  const inputStyle = {
    background: 'var(--input-bg)',
    border: '1px solid var(--input-border)',
    color: 'var(--text-1)',
    borderRadius: '0.875rem',
    padding: '0.625rem 1rem',
    fontSize: '0.875rem',
    fontWeight: 500,
    width: '100%',
    outline: 'none',
    fontFamily: 'inherit',
  }

  return (
    <div className="space-y-6 pb-20">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--text-1)' }}>Accounts</h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--text-2)' }}>Manage balances and transfer between accounts</p>
        </div>
        <div className="flex items-center gap-3">
          {accounts.length >= 2 && (
            <button
              onClick={() => { setFromId(accounts[0]?.id || ''); setToId(accounts[1]?.id || ''); setTransferOpen(true) }}
              className="flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-bold transition-all"
              style={{ background: 'rgba(var(--accent-rgb),0.1)', color: 'var(--accent)', border: '1px solid rgba(var(--accent-rgb),0.2)' }}
            >
              <ArrowLeftRight className="w-4 h-4" />
              Transfer
            </button>
          )}
          <div className="glass-card !p-4">
            <p className="text-[10px] font-bold uppercase tracking-widest mb-0.5" style={{ color: 'var(--text-3)' }}>{isPastMonth ? `Total at end of ${ledgerMonthKey}` : 'Total'}</p>
            <p className="text-xl font-extrabold tabular-nums" style={{ color: 'var(--text-1)' }}>{formatCurrency(total, currency)}</p>
          </div>
        </div>
      </div>

      {/* Bank cards scroll row */}
      {accounts.length > 0 ? (
        <div className="scroll-touch flex gap-4 overflow-x-auto pb-2 -mx-1 px-1" style={{ scrollSnapType: 'x mandatory' }}>
          {accounts.map((a, idx) => {
            const bal = Number(balances[a.id] || 0)
            const isActive = a.id === active
            const isCredit = a.kind === 'credit'
            const owed = creditOwed(bal)
            const limit = Number(a.creditLimit || 0)
            const usedPct = limit > 0 ? Math.min(100, (owed / limit) * 100) : 0
            return (
              <button
                key={a.id}
                type="button"
                onClick={() => setActive(a.id)}
                className="bank-card flex-shrink-0 text-left"
                style={{
                  width: 260,
                  background: isCredit ? CREDIT_GRADIENT : CARD_GRADIENTS[idx % CARD_GRADIENTS.length],
                  boxShadow: isActive
                    ? `0 16px 48px rgba(0,0,0,0.25), 0 0 0 3px rgba(255,255,255,0.3)`
                    : '0 8px 24px rgba(0,0,0,0.15)',
                  scrollSnapAlign: 'start',
                  opacity: isActive ? 1 : 0.75,
                  transform: isActive ? 'translateY(-4px) scale(1.01)' : 'none',
                  transition: 'all 0.3s cubic-bezier(0.34,1.56,0.64,1)',
                }}
              >
                {/* Card chip decoration */}
                <div className="flex items-center justify-between mb-6">
                  <div className="flex items-center gap-2">
                    <CreditCard className="w-5 h-5 text-white/80" />
                    <span className="text-xs font-bold text-white/80 uppercase tracking-wider">Livio</span>
                  </div>
                  {isCredit
                    ? <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full text-white" style={{ background: 'rgba(255,255,255,0.18)' }}>Credit</span>
                    : <Building2 className="w-5 h-5 text-white/60" />}
                </div>
                {isCredit ? (
                  <>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-white/70">Owed</p>
                    <p className="text-2xl font-extrabold text-white tabular-nums mb-1">
                      {formatCurrency(owed, currency)}
                    </p>
                    <p className="text-sm font-semibold text-white/80">{a.name}</p>
                    {limit > 0 && (
                      <div className="mt-3">
                        <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.22)' }}>
                          <div className="h-full rounded-full" style={{ width: `${usedPct}%`, background: usedPct >= 90 ? '#fecaca' : '#fff' }} />
                        </div>
                        <p className="mt-1.5 text-[11px] font-semibold text-white/80 tabular-nums">
                          {formatCurrency(Math.max(0, limit - owed), currency)} available of {formatCurrency(limit, currency)}
                        </p>
                      </div>
                    )}
                    {a.dueDay > 0 && (
                      <p className="mt-1 text-[11px] font-semibold text-white/70">Bill due on day {a.dueDay}</p>
                    )}
                  </>
                ) : (
                  <>
                    <p className="text-2xl font-extrabold text-white tabular-nums mb-1">
                      {formatCurrency(bal, currency)}
                    </p>
                    <p className="text-sm font-semibold text-white/80">{a.name}</p>
                  </>
                )}
                {isActive && (
                  <div className="mt-3 flex items-center gap-1.5">
                    <div className="w-1.5 h-1.5 rounded-full surface-1 animate-pulse" />
                    <span className="text-[10px] font-bold text-white/70 uppercase tracking-wider">Active</span>
                  </div>
                )}
              </button>
            )
          })}
        </div>
      ) : (
        <div className="glass-card flex flex-col items-center py-10" style={{ color: 'var(--text-3)' }}>
          <CreditCard className="w-10 h-10 mb-3 opacity-40" />
          <p className="text-sm">No accounts yet — add one in Settings</p>
        </div>
      )}

      {/* Breakdown */}
      {accounts.length > 0 && (
        <>
          {debt > 0 && (
            <div className="grid grid-cols-3 gap-3">
              {[['Cash & bank', assets, 'var(--text-1)'], ['Card debt', debt, 'var(--danger)'], ['Net worth', assets - debt, assets - debt >= 0 ? 'var(--success)' : 'var(--danger)']].map(([l, v, c]) => (
                <div key={l} className="glass-card !p-4">
                  <p className="text-[10px] font-bold uppercase tracking-widest mb-1" style={{ color: 'var(--text-3)' }}>{l}</p>
                  <p className="text-base sm:text-lg font-extrabold tabular-nums truncate" style={{ color: c }}>{formatCurrency(v, currency)}</p>
                </div>
              ))}
            </div>
          )}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <AccountBalanceChart rows={accounts.map((a) => ({ ...a, balance: Number(balances[a.id] || 0) }))} currency={currency}
              onSelect={(row) => (row.kind === 'credit' ? router.push(accountHref(row)) : setActive(row.id))} />
            <MonthlyTrendChart data={flow} currency={currency} title={`${activeAccount?.name || 'Account'} — 6 months`} subtitle="In and out of this account · tap a month"
              onSelect={(row) => router.push(ledgerHref({ month: row.key, account: active }))} />
          </div>
        </>
      )}

      {/* Transaction list for active account */}
      <div className="glass-card">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-base font-bold" style={{ color: 'var(--text-1)' }}>
              {activeAccount?.name || 'Account'} — Transactions
            </h2>
            <SegmentedControl size="sm" value={txScope} onChange={setTxScope}
              options={[{ value: 'month', label: ledgerMonthKey }, { value: 'all', label: 'All' }]} />
          </div>
          {activeAccount?.kind === 'credit' && (
            <Link
              href={`/dashboard/cards/${activeAccount.id}`}
              className="accent-btn flex items-center gap-1.5 px-3 py-2 text-xs shrink-0"
            >
              Statements, EMI &amp; pay
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>

        {activeTx.length === 0 ? (
          <div className="flex flex-col items-center py-10" style={{ color: 'var(--text-3)' }}>
            <ArrowLeftRight className="w-8 h-8 mb-2 opacity-40" />
            <p className="text-sm">No transactions for this account</p>
          </div>
        ) : (
          <div className="space-y-2">
            {activeTx.map((t) => {
              const isExp = t.type === 'expense'
              const isTransfer = t.category === 'Transfer'
              const iconBg = isTransfer
                ? 'rgba(var(--accent-rgb),0.12)'
                : isExp ? 'rgba(239,68,68,0.12)' : 'rgba(34,197,94,0.12)'
              const iconColor = isTransfer ? 'var(--accent)' : isExp ? '#ef4444' : '#22c55e'
              const Icon = isTransfer ? ArrowLeftRight : isExp ? ArrowDownCircle : ArrowUpCircle

              return (
                <div key={t.id} onClick={() => setEditTx(t)} className="item-row flex items-center gap-3 cursor-pointer">
                  <div className="icon-circle" style={{ background: iconBg }}>
                    <Icon className="w-4 h-4" style={{ color: iconColor }} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold truncate" style={{ color: 'var(--text-1)' }}>
                        {t.description || t.category}
                      </p>
                      {isTransfer
                        ? <span className="badge-transfer">Transfer</span>
                        : isExp
                          ? <span className="badge-expense">Expense</span>
                          : <span className="badge-income">Income</span>
                      }
                    </div>
                    <p className="text-xs mt-0.5" style={{ color: 'var(--text-3)' }}>{t.date}</p>
                  </div>
                  <span className="text-sm font-bold tabular-nums shrink-0" style={{ color: isExp ? '#ef4444' : '#22c55e' }}>
                    {isExp ? '−' : '+'}{formatCurrency(Number(t.amount || 0), currency)}
                  </span>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Transfer Modal */}
      {transferOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <button type="button" className="absolute inset-0" style={{ background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(6px)' }} onClick={() => setTransferOpen(false)} />
          <div className="glass-modal relative w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2">
                <div className="icon-circle" style={{ background: 'rgba(var(--accent-rgb),0.12)' }}>
                  <ArrowLeftRight className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                </div>
                <h3 className="text-base font-bold" style={{ color: 'var(--text-1)' }}>Internal Transfer</h3>
              </div>
              <button type="button" onClick={() => setTransferOpen(false)} className="p-1.5 rounded-xl" style={{ color: 'var(--text-2)' }}>
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleTransfer} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-2)' }}>From</label>
                  <select value={fromId} onChange={(e) => setFromId(e.target.value)} required style={inputStyle}>
                    {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-2)' }}>To</label>
                  <select value={toId} onChange={(e) => setToId(e.target.value)} required style={inputStyle}>
                    {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-2)' }}>Amount</label>
                <input
                  type="number"
                  value={transferAmt}
                  onChange={(e) => setTransferAmt(e.target.value)}
                  placeholder="0.00"
                  step="0.01"
                  min="0.01"
                  required
                  style={inputStyle}
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-2)' }}>Date</label>
                <input type="date" value={transferDate} onChange={(e) => setTransferDate(e.target.value)} required style={inputStyle} />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-2)' }}>Note (optional)</label>
                <input type="text" value={transferNote} onChange={(e) => setTransferNote(e.target.value)} placeholder="e.g. Moving savings" style={inputStyle} />
              </div>

              {transferMsg && <p className="text-xs font-medium" style={{ color: '#ef4444' }}>{transferMsg}</p>}

              <div className="flex gap-3 pt-1">
                <button type="button" onClick={() => setTransferOpen(false)}
                  className="flex-1 py-2.5 rounded-2xl text-sm font-bold"
                  style={{ border: '1px solid var(--input-border)', color: 'var(--text-1)' }}>
                  Cancel
                </button>
                <button type="submit" className="accent-btn flex-1 py-2.5">
                  Transfer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <TransactionEditSheet open={!!editTx} tx={editTx ? transactions.find((x) => x.id === editTx.id) || null : null} onClose={() => setEditTx(null)} />
    </div>
  )
}
