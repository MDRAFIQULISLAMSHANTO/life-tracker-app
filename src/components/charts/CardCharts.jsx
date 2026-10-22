'use client'

import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatCurrency } from '../../utils/formatters'
import { useTheme } from '../../context/ThemeContext'
import { CATEGORICAL, chartMode, moneyColors } from '../../lib/chartColors'
import { monthLabel } from '../../lib/forecast'

const short = (v) => {
  const n = Math.abs(v)
  if (n >= 1e6) return `${(v / 1e6).toFixed(1)}M`
  if (n >= 1000) return `${Math.round(v / 1000)}k`
  return String(Math.round(v))
}

function Tip({ active, payload, currency, title }) {
  if (!active || !payload?.length) return null
  return (
    <div style={{ background: 'var(--surface)', border: '1px solid var(--card-border)', borderRadius: 12, padding: '10px 14px', minWidth: 170 }}>
      <p style={{ fontWeight: 700, color: 'var(--text-2)', marginBottom: 6, fontSize: 12 }}>{title(payload[0].payload)}</p>
      {payload.map((p) => (
        <div key={p.dataKey} className="flex items-center gap-2 text-xs mb-0.5">
          <span className="w-2.5 h-2.5 rounded-sm" style={{ background: p.color || p.fill }} />
          <span style={{ color: 'var(--text-2)' }}>{p.name}</span>
          <span className="ml-auto font-bold tabular-nums" style={{ color: 'var(--text-1)' }}>{formatCurrency(p.value, currency)}</span>
        </div>
      ))}
    </div>
  )
}

function Legend({ items }) {
  return (
    <div className="flex flex-wrap items-center gap-4">
      {items.map(([c, l]) => (
        <span key={l} className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--text-2)' }}>
          <span className="w-2.5 h-2.5 rounded-sm" style={{ background: c }} />{l}
        </span>
      ))}
    </div>
  )
}

/** Billed vs paid for each statement, oldest → newest. */
export function StatementHistoryChart({ statements = [], currency, onSelect }) {
  const { theme } = useTheme()
  const C = moneyColors(theme)
  const data = [...statements].slice(0, 12).reverse().map((s) => ({
    label: monthLabel(s.close.slice(0, 7), false), full: monthLabel(s.close.slice(0, 7)), billed: s.balance, paid: s.paid, close: s.close,
  }))
  return (
    <div className="dashboard-glass-card">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
        <div>
          <h3 className="text-base font-bold" style={{ color: 'var(--text-1)' }}>Bills vs payments</h3>
          <p className="text-xs" style={{ color: 'var(--text-2)' }}>Each statement and what you paid toward it</p>
        </div>
        <Legend items={[[C.expense, 'Billed'], [C.income, 'Paid']]} />
      </div>
      {data.length ? (
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={data} barGap={2} barCategoryGap="28%" margin={{ top: 6, right: 6, left: 0, bottom: 0 }} onClick={onSelect ? (st) => st?.activePayload?.[0]?.payload && onSelect(st.activePayload[0].payload.close) : undefined} style={onSelect ? { cursor: 'pointer' } : undefined}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--card-border)" vertical={false} />
            <XAxis dataKey="label" tick={{ fill: 'var(--text-3)', fontSize: 11, fontWeight: 600 }} tickLine={false} axisLine={false} />
            <YAxis tick={{ fill: 'var(--text-3)', fontSize: 11 }} tickLine={false} axisLine={false} width={40} tickFormatter={short} />
            <Tooltip content={<Tip currency={currency} title={(r) => `${r.full} statement`} />} cursor={{ fill: 'rgba(var(--accent-rgb),0.06)' }} />
            <Bar dataKey="billed" name="Billed" fill={C.expense} radius={[4, 4, 0, 0]} maxBarSize={22} />
            <Bar dataKey="paid" name="Paid" fill={C.income} radius={[4, 4, 0, 0]} maxBarSize={22} />
          </BarChart>
        </ResponsiveContainer>
      ) : (
        <p className="text-sm py-10 text-center" style={{ color: 'var(--text-3)' }}>Appears after the first statement.</p>
      )}
    </div>
  )
}

/** Per EMI: principal already billed, principal still to come, and interest — stacked. */
export function EmiBreakdownChart({ rows = [], currency }) {
  const { theme } = useTheme()
  const P = CATEGORICAL[chartMode(theme)]
  const colors = { billed: P[0], left: P[6], interest: P[1] }
  if (!rows.length) return null
  const height = Math.max(120, rows.length * 44 + 40)
  return (
    <div className="dashboard-glass-card">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
        <div>
          <h3 className="text-base font-bold" style={{ color: 'var(--text-1)' }}>EMI breakdown</h3>
          <p className="text-xs" style={{ color: 'var(--text-2)' }}>Billed so far, still to bill, and interest</p>
        </div>
        <Legend items={[[colors.billed, 'Billed'], [colors.left, 'Still to bill'], [colors.interest, 'Interest']]} />
      </div>
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={rows} layout="vertical" barCategoryGap="30%" margin={{ top: 0, right: 10, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--card-border)" horizontal={false} />
          <XAxis type="number" tick={{ fill: 'var(--text-3)', fontSize: 11 }} tickLine={false} axisLine={false} tickFormatter={short} />
          <YAxis type="category" dataKey="name" width={96} tick={{ fill: 'var(--text-2)', fontSize: 11, fontWeight: 600 }} tickLine={false} axisLine={false}
            tickFormatter={(v) => (v.length > 13 ? `${v.slice(0, 12)}…` : v)} />
          <Tooltip content={<Tip currency={currency} title={(r) => r.name} />} cursor={{ fill: 'rgba(var(--accent-rgb),0.06)' }} />
          <Bar dataKey="billed" name="Billed" stackId="a" fill={colors.billed} stroke="var(--card-bg)" strokeWidth={2} />
          <Bar dataKey="left" name="Still to bill" stackId="a" fill={colors.left} stroke="var(--card-bg)" strokeWidth={2} />
          <Bar dataKey="interest" name="Interest" stackId="a" fill={colors.interest} stroke="var(--card-bg)" strokeWidth={2} radius={[0, 4, 4, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

/** Owed balance month by month under the payoff plan. */
export function PayoffProjection({ rows = [], owedNow, currency }) {
  const { theme } = useTheme()
  const color = moneyColors(theme).income
  const data = [{ label: 'Now', full: 'Today', owed: owedNow }, ...rows.map((r) => ({ label: monthLabel(r.month, false), full: monthLabel(r.month), owed: r.owedAfter, pay: r.pay }))]
  return (
    <ResponsiveContainer width="100%" height={180}>
      <AreaChart data={data} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="payoffGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.25} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--card-border)" vertical={false} />
        <XAxis dataKey="label" tick={{ fill: 'var(--text-3)', fontSize: 11 }} tickLine={false} axisLine={false} />
        <YAxis tick={{ fill: 'var(--text-3)', fontSize: 11 }} tickLine={false} axisLine={false} width={40} tickFormatter={short} />
        <Tooltip content={<Tip currency={currency} title={(r) => (r.pay ? `${r.full} — pay ${formatCurrency(r.pay, currency)}` : r.full)} />} />
        <Area type="monotone" dataKey="owed" name="Still owed" stroke={color} strokeWidth={2} fill="url(#payoffGrad)" />
      </AreaChart>
    </ResponsiveContainer>
  )
}
