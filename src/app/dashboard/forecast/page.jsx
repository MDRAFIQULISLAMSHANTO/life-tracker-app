'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis, ReferenceLine } from 'recharts'
import { AlertTriangle, CalendarRange, Check, ChevronDown, CreditCard, Pencil, Plus, SkipForward, Trash2 } from 'lucide-react'
import { useAuth } from '../../../context/AuthContext'
import { useFinance, loanOutstanding } from '../../../context/FinanceContext'
import { useTheme } from '../../../context/ThemeContext'
import { usePrivacy } from '../../../context/PrivacyContext'
import { formatCurrency } from '../../../utils/formatters'
import { CATEGORICAL, chartMode, moneyColors } from '../../../lib/chartColors'
import { buildForecast, monthLabel } from '../../../lib/forecast'
import { buildCardLedger, todayISO } from '../../../lib/creditCard'
import { Badge, Button, Card, Field, Input, PageHeader, SegmentedControl, Select, Sheet, StatTile } from '../../../components/ui'

const SOURCE = {
  recurring: { label: 'Recurring', color: 'var(--accent)' },
  planned: { label: 'Planned', color: 'var(--warning)' },
  loan: { label: 'Loan', color: 'var(--text-2)' },
  card: { label: 'Card', color: 'var(--danger)' },
}

const short = (v) => {
  const n = Math.abs(v)
  if (n >= 1e6) return `${(v / 1e6).toFixed(1)}M`
  if (n >= 1000) return `${Math.round(v / 1000)}k`
  return String(Math.round(v))
}

function PlanSheet({ open, onClose, item }) {
  const { expenseCategories, incomeCategories, accounts, savePlannedItem } = useFinance()
  const [type, setType] = useState(item?.type || 'expense')
  const [amount, setAmount] = useState(item ? String(item.amount) : '')
  const [category, setCategory] = useState(item?.category || '')
  const [description, setDescription] = useState(item?.description || '')
  const [date, setDate] = useState(item?.date || todayISO())
  const [accountId, setAccountId] = useState(item?.accountId || accounts.find((a) => a.kind !== 'credit')?.id || '')
  const [error, setError] = useState('')
  const cats = type === 'income' ? incomeCategories : expenseCategories

  const submit = (e) => {
    e.preventDefault()
    const r = savePlannedItem({ ...(item || {}), type, amount, category: category || cats[0], description, date, accountId, status: item?.status || 'planned' })
    if (!r.ok) { setError(r.error); return }
    onClose()
  }
  return (
    <Sheet open={open} onClose={onClose} title={item ? 'Edit plan' : 'Plan a future income or expense'}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <SegmentedControl value={type} onChange={(v) => { setType(v); setCategory('') }}
          options={[{ value: 'expense', label: 'Money out' }, { value: 'income', label: 'Money in' }]} />
        <Field label="What is it?"><Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Laptop, Eid bonus, wedding gift…" required /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Amount"><Input type="number" inputMode="decimal" min="0.01" step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
          <Field label="Expected on"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Category">
            <Select value={category || cats[0]} onChange={(e) => setCategory(e.target.value)}>
              {cats.map((c) => <option key={c}>{c}</option>)}
            </Select>
          </Field>
          <Field label="Account">
            <Select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}{a.kind === 'credit' ? ' (card)' : ''}</option>)}
            </Select>
          </Field>
        </div>
        {error && <p className="text-xs font-semibold" style={{ color: 'var(--danger)' }}>{error}</p>}
        <Button type="submit" full>{item ? 'Save' : 'Add to forecast'}</Button>
      </form>
    </Sheet>
  )
}

function ForecastTooltip({ active, payload, currency }) {
  if (!active || !payload?.length) return null
  const r = payload[0].payload
  return (
    <div style={{ background: 'var(--surface)', border: '1px solid var(--card-border)', borderRadius: 12, padding: '10px 14px', minWidth: 180 }}>
      <p style={{ fontWeight: 700, color: 'var(--text-2)', marginBottom: 6, fontSize: 12 }}>{r.fullLabel}</p>
      {[['In', r.inflow], ['Out', r.outflow], ['Cash at month end', r.endCash]].map(([k, v]) => (
        <div key={k} className="flex justify-between gap-4 text-xs mb-0.5">
          <span style={{ color: 'var(--text-2)' }}>{k}</span>
          <span className="font-bold tabular-nums" style={{ color: 'var(--text-1)' }}>{formatCurrency(v, currency)}</span>
        </div>
      ))}
    </div>
  )
}

export default function ForecastPage() {
  const { user, loading } = useAuth()
  const finance = useFinance()
  const { currency, accounts, plannedItems, completePlannedItem, skipPlannedItem, deletePlannedItem, transactions, cardEmis } = finance
  const { theme } = useTheme()
  const { mask, revealed } = usePrivacy()
  const C = moneyColors(theme)
  const P = CATEGORICAL[chartMode(theme)]

  const [horizon, setHorizon] = useState(6)
  const [openMonth, setOpenMonth] = useState(null)
  const [editing, setEditing] = useState(null) // null | 'new' | item

  const fc = useMemo(() => buildForecast({
    accounts, accountBalances: finance.accountBalances, transactions, recurring: finance.recurring,
    plannedItems, loans: finance.loans, cardEmis, months: horizon, loanOutstanding,
  }), [accounts, finance.accountBalances, transactions, finance.recurring, plannedItems, finance.loans, cardEmis, horizon])

  const byId = useMemo(() => Object.fromEntries(accounts.map((a) => [a.id, a])), [accounts])
  const cards = accounts.filter((a) => a.kind === 'credit').map((c) => ({
    card: c, ledger: buildCardLedger(c, transactions, cardEmis.filter((e) => e.cardId === c.id), byId),
  }))

  if (loading || !user) return null

  const shortMonth = fc.rows.find((r) => r.endCash < 0)
  const upcoming = plannedItems.filter((p) => p.status === 'planned').sort((a, b) => a.date.localeCompare(b.date))
  const past = plannedItems.filter((p) => p.status !== 'planned').slice(0, 10)
  const m = (v) => mask(formatCurrency(v, currency))

  return (
    <div className="space-y-5 pb-24">
      <PageHeader
        title="Forecast"
        subtitle="Where your cash is heading — recurring, planned, loans and card bills"
        icon={CalendarRange}
        actions={<Button size="sm" onClick={() => setEditing('new')}><Plus className="w-3.5 h-3.5" /> Plan item</Button>}
      />

      <div className="flex justify-end">
        <SegmentedControl value={String(horizon)} onChange={(v) => setHorizon(Number(v))} size="sm"
          options={[{ value: '3', label: '3 months' }, { value: '6', label: '6 months' }, { value: '12', label: '12 months' }]} />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatTile label="Cash now" value={m(fc.startCash)} hint="All non-card accounts" />
        <StatTile label={`In ${horizon} months`} value={m(fc.endCash)} tone={fc.endCash >= fc.startCash ? 'positive' : 'negative'}
          hint={`${fc.endCash >= fc.startCash ? '+' : ''}${mask(formatCurrency(fc.endCash - fc.startCash, currency))}`} />
        <StatTile label="Lowest point" value={m(fc.lowest?.endCash ?? 0)} tone={fc.lowest?.endCash < 0 ? 'negative' : undefined} hint={fc.lowest?.fullLabel} />
        <StatTile label="Planned items" value={String(upcoming.length)} hint={upcoming[0] ? `next: ${upcoming[0].description || upcoming[0].category}` : 'none yet'} />
      </div>

      {shortMonth && (
        <div className="rounded-2xl p-4 flex items-start gap-3" style={{ background: 'color-mix(in srgb, var(--danger) 10%, transparent)', border: '1px solid var(--card-border)' }}>
          <AlertTriangle className="w-5 h-5 shrink-0" style={{ color: 'var(--danger)' }} />
          <p className="text-sm" style={{ color: 'var(--text-1)' }}>
            Cash runs short in <strong>{shortMonth.fullLabel}</strong> by <strong>{m(-shortMonth.endCash)}</strong>.
            Move a planned expense later, or set a longer card payoff target.
          </p>
        </div>
      )}

      <Card>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <h3 className="text-base font-bold" style={{ color: 'var(--text-1)' }}>Cash flow forecast</h3>
          <div className="flex items-center gap-4">
            {[[C.income, 'In'], [C.expense, 'Out'], [P[6], 'Cash at month end']].map(([c, l]) => (
              <span key={l} className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--text-2)' }}>
                <span className="w-2.5 h-2.5 rounded-sm" style={{ background: c }} />{l}
              </span>
            ))}
          </div>
        </div>
        <div style={{ filter: revealed ? 'none' : 'blur(9px)', transition: 'filter 0.3s' }} aria-hidden={!revealed}>
          <ResponsiveContainer width="100%" height={260}>
            <ComposedChart data={fc.rows} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--card-border)" vertical={false} />
              <XAxis dataKey="label" tick={{ fill: 'var(--text-3)', fontSize: 11, fontWeight: 600 }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fill: 'var(--text-3)', fontSize: 11 }} tickLine={false} axisLine={false} width={44} tickFormatter={short} />
              <ReferenceLine y={0} stroke="var(--text-3)" strokeDasharray="4 4" />
              <Tooltip content={<ForecastTooltip currency={currency} />} cursor={{ fill: 'rgba(var(--accent-rgb),0.06)' }} />
              <Bar dataKey="inflow" name="In" fill={C.income} radius={[4, 4, 0, 0]} maxBarSize={20} />
              <Bar dataKey="outflow" name="Out" fill={C.expense} radius={[4, 4, 0, 0]} maxBarSize={20} />
              <Line dataKey="endCash" name="Cash" stroke={P[6]} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, fill: 'var(--card-bg)' }} type="monotone" />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Month breakdown */}
      <Card>
        <h3 className="text-base font-bold mb-3" style={{ color: 'var(--text-1)' }}>Month by month</h3>
        <div className="space-y-2">
          {fc.rows.map((r) => {
            const isOpen = openMonth === r.key
            return (
              <div key={r.key} className="rounded-2xl" style={{ background: 'var(--input-bg)', border: '1px solid var(--card-border)' }}>
                <button type="button" onClick={() => setOpenMonth(isOpen ? null : r.key)} className="w-full flex items-center gap-3 px-4 py-3 text-left">
                  <span className="text-sm font-extrabold w-20 shrink-0" style={{ color: 'var(--text-1)' }}>{r.fullLabel}</span>
                  <span className="flex-1 text-xs tabular-nums" style={{ color: 'var(--text-2)' }}>
                    +{m(r.inflow)} · −{m(r.outflow)}
                  </span>
                  <span className="text-sm font-extrabold tabular-nums" style={{ color: r.endCash < 0 ? 'var(--danger)' : 'var(--text-1)' }}>{m(r.endCash)}</span>
                  <ChevronDown className="w-4 h-4 transition-transform" style={{ color: 'var(--text-3)', transform: isOpen ? 'rotate(180deg)' : 'none' }} />
                </button>
                {isOpen && (
                  <div className="px-4 pb-3">
                    {r.items.length ? r.items.map((it, i) => (
                      <div key={i} className="flex items-center justify-between gap-3 py-1.5 text-xs" style={{ borderTop: '1px solid var(--card-border)' }}>
                        <div className="flex items-center gap-2 min-w-0">
                          <Badge color={SOURCE[it.source].color}>{SOURCE[it.source].label}</Badge>
                          <span className="truncate" style={{ color: 'var(--text-1)' }}>{it.label}{it.overdue ? ' (overdue)' : ''}</span>
                        </div>
                        <span className="font-bold tabular-nums shrink-0" style={{ color: 'var(--text-1)' }}>{it.type === 'income' ? '+' : '−'}{m(it.amount)}</span>
                      </div>
                    )) : <p className="text-xs" style={{ color: 'var(--text-3)' }}>Nothing expected.</p>}
                  </div>
                )}
              </div>
            )
          })}
        </div>
        <p className="mt-3 text-[11px]" style={{ color: 'var(--text-3)' }}>
          Includes active <Link href="/dashboard/recurring" className="underline">recurring rules</Link>, your planned items, loan auto-installments and card bills. Everyday spending you haven&apos;t planned isn&apos;t included.
        </p>
      </Card>

      {/* Planned items */}
      <Card>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-base font-bold" style={{ color: 'var(--text-1)' }}>Planned</h3>
          <Button size="sm" variant="secondary" onClick={() => setEditing('new')}><Plus className="w-3.5 h-3.5" /> Add</Button>
        </div>
        {upcoming.length ? (
          <div className="space-y-2">
            {upcoming.map((p) => (
              <div key={p.id} className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-xl px-4 py-3" style={{ background: 'var(--input-bg)', border: '1px solid var(--card-border)' }}>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold truncate" style={{ color: 'var(--text-1)' }}>
                    {p.type === 'income' ? '+' : '−'}{m(p.amount)} · {p.description || p.category}
                  </p>
                  <p className="text-xs" style={{ color: p.date < todayISO() ? 'var(--danger)' : 'var(--text-3)' }}>
                    {p.date < todayISO() ? 'Was due ' : ''}{p.date} · {p.category} · {accounts.find((a) => a.id === p.accountId)?.name || 'default account'}
                  </p>
                </div>
                <div className="flex gap-1.5 shrink-0">
                  <Button size="sm" onClick={() => completePlannedItem(p.id)} title="It happened — record it"><Check className="w-3.5 h-3.5" /> Done</Button>
                  <Button size="sm" variant="secondary" onClick={() => skipPlannedItem(p.id)} aria-label="Skip"><SkipForward className="w-3.5 h-3.5" /></Button>
                  <Button size="sm" variant="secondary" onClick={() => setEditing(p)} aria-label="Edit"><Pencil className="w-3.5 h-3.5" /></Button>
                  <Button size="sm" variant="ghost" onClick={() => deletePlannedItem(p.id)} aria-label="Delete"><Trash2 className="w-3.5 h-3.5" /></Button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm" style={{ color: 'var(--text-3)' }}>Add things you know are coming — a bonus, a trip, school fees — and see their effect above.</p>
        )}
        {past.length > 0 && (
          <p className="mt-3 text-[11px]" style={{ color: 'var(--text-3)' }}>
            Recently: {past.map((p) => `${p.description || p.category} (${p.status})`).join(', ')}
          </p>
        )}
      </Card>

      {/* Card payoff targets */}
      {cards.length > 0 && (
        <Card>
          <h3 className="text-base font-bold mb-3" style={{ color: 'var(--text-1)' }}>Card payoff targets</h3>
          <div className="space-y-2">
            {cards.map(({ card, ledger }) => (
              <Link key={card.id} href={`/dashboard/cards/${card.id}`} className="flex items-center gap-3 rounded-xl px-4 py-3" style={{ background: 'var(--input-bg)', border: '1px solid var(--card-border)' }}>
                <CreditCard className="w-4 h-4 shrink-0" style={{ color: 'var(--text-2)' }} />
                <span className="flex-1 text-sm font-bold truncate" style={{ color: 'var(--text-1)' }}>{card.name}</span>
                <span className="text-xs tabular-nums" style={{ color: 'var(--text-2)' }}>
                  {m(ledger.owed)} owed · {card.payoffTarget ? `clear by ${monthLabel(card.payoffTarget.month)}` : 'no target'}
                </span>
              </Link>
            ))}
          </div>
        </Card>
      )}

      {editing && <PlanSheet open item={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  )
}
