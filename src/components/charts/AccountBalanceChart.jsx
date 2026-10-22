'use client'

import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatCurrency } from '../../utils/formatters'
import { useTheme } from '../../context/ThemeContext'
import { moneyColors } from '../../lib/chartColors'

const short = (v) => {
  const n = Math.abs(v)
  if (n >= 1e6) return `${(v / 1e6).toFixed(1)}M`
  if (n >= 1000) return `${Math.round(v / 1000)}k`
  return String(Math.round(v))
}

/**
 * Every account's balance on one axis: money you hold to the right, card debt
 * to the left. Polarity, so it uses the money-in / money-out pair.
 */
export default function AccountBalanceChart({ rows = [], currency, onSelect }) {
  const { theme } = useTheme()
  const C = moneyColors(theme)
  const data = rows.map((r) => ({ id: r.id, name: r.name, value: Math.round(r.balance * 100) / 100, credit: r.kind === 'credit', kind: r.kind }))
  const height = Math.max(140, data.length * 40 + 30)
  const Tip = ({ active, payload }) => {
    if (!active || !payload?.length) return null
    const r = payload[0].payload
    return (
      <div style={{ background: 'var(--surface)', border: '1px solid var(--card-border)', borderRadius: 12, padding: '10px 14px' }}>
        <p className="text-xs font-bold mb-1" style={{ color: 'var(--text-2)' }}>{r.name}{r.credit ? ' (card)' : ''}</p>
        <p className="text-sm font-extrabold tabular-nums" style={{ color: 'var(--text-1)' }}>
          {r.credit ? `${formatCurrency(Math.max(0, -r.value), currency)} owed` : formatCurrency(r.value, currency)}
        </p>
      </div>
    )
  }
  return (
    <div className="dashboard-glass-card">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
        <div>
          <h3 className="text-base font-bold" style={{ color: 'var(--text-1)' }}>Where your money is</h3>
          <p className="text-xs" style={{ color: 'var(--text-2)' }}>Balance per account · cards show what you owe</p>
        </div>
        <div className="flex items-center gap-4">
          {[[C.income, 'Held'], [C.expense, 'Owed']].map(([c, l]) => (
            <span key={l} className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--text-2)' }}>
              <span className="w-2.5 h-2.5 rounded-sm" style={{ background: c }} />{l}
            </span>
          ))}
        </div>
      </div>
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={data} layout="vertical" barCategoryGap="30%" margin={{ top: 0, right: 10, left: 0, bottom: 0 }} onClick={onSelect ? (st) => st?.activePayload?.[0]?.payload && onSelect(st.activePayload[0].payload) : undefined} style={onSelect ? { cursor: 'pointer' } : undefined}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--card-border)" horizontal={false} />
          <XAxis type="number" tick={{ fill: 'var(--text-3)', fontSize: 11 }} tickLine={false} axisLine={false} tickFormatter={short} />
          <YAxis type="category" dataKey="name" width={90} tick={{ fill: 'var(--text-2)', fontSize: 11, fontWeight: 600 }} tickLine={false} axisLine={false}
            tickFormatter={(v) => (v.length > 12 ? `${v.slice(0, 11)}…` : v)} />
          <ReferenceLine x={0} stroke="var(--text-3)" />
          <Tooltip content={<Tip />} cursor={{ fill: 'rgba(var(--accent-rgb),0.06)' }} />
          <Bar dataKey="value" maxBarSize={18} radius={4}>
            {data.map((d) => <Cell key={d.name} fill={d.value < 0 ? C.expense : C.income} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
