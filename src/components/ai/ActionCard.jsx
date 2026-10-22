'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowDownCircle, ArrowLeftRight, ArrowUpCircle, Check, CreditCard, FileText, X } from 'lucide-react'
import { useFinance } from '../../context/FinanceContext'
import { formatCurrency } from '../../utils/formatters'
import { applyAction } from '../../lib/aiClient'
import { accountHref } from '../../lib/links'

const META = {
  expense: { label: 'Expense', Icon: ArrowDownCircle, color: 'var(--danger)' },
  income: { label: 'Income', Icon: ArrowUpCircle, color: 'var(--success)' },
  card_payment: { label: 'Card bill payment', Icon: CreditCard, color: 'var(--accent)' },
  transfer: { label: 'Transfer', Icon: ArrowLeftRight, color: 'var(--accent)' },
  card_statement: { label: 'Card statement', Icon: FileText, color: 'var(--warning)' },
}

const box = 'w-full rounded-lg px-2.5 py-1.5 text-xs outline-none'
const boxStyle = { background: 'var(--card-bg)', border: '1px solid var(--card-border)', color: 'var(--text-1)', minHeight: 34 }

function L({ label, children, wide }) {
  return (
    <label className={wide ? 'col-span-2' : ''}>
      <span className="block text-[10px] font-bold uppercase tracking-wider mb-0.5" style={{ color: 'var(--text-3)' }}>{label}</span>
      {children}
    </label>
  )
}

/**
 * One record the AI proposes. Every field is editable; nothing is saved until
 * "Add". Saving goes through the same context functions as the forms, so card
 * limits, transfer pairing and statement rules all apply.
 */
export default function ActionCard({ action, onDone, onDiscard }) {
  const finance = useFinance()
  const { accounts, expenseCategories, incomeCategories, otherCategories, currency } = finance
  const [a, setA] = useState(action)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(null)
  const set = (k) => (e) => setA((p) => ({ ...p, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))
  const meta = META[a.kind]
  const cards = accounts.filter((x) => x.kind === 'credit')

  const save = () => {
    const res = applyAction({ ...a, amount: Number(a.amount), statementBalance: Number(a.statementBalance), minimumDue: a.minimumDue === '' ? null : a.minimumDue, totalOutstanding: a.totalOutstanding === '' ? null : a.totalOutstanding }, finance)
    if (!res?.ok) { setError(res?.error || 'Could not save.'); return }
    setSaved(a)
    onDone?.(a)
  }

  if (saved) {
    const acc = accounts.find((x) => x.id === (a.accountId || a.cardId || a.toId))
    return (
      <div className="rounded-xl px-3 py-2.5 flex items-center gap-2 text-xs" style={{ background: 'color-mix(in srgb, var(--success) 10%, transparent)', border: '1px solid var(--card-border)' }}>
        <Check className="w-4 h-4 shrink-0" style={{ color: 'var(--success)' }} />
        <span className="flex-1 min-w-0 truncate" style={{ color: 'var(--text-1)' }}>
          Added {meta.label.toLowerCase()} {a.amount ? formatCurrency(Number(a.amount), currency) : formatCurrency(Number(a.statementBalance), currency)}
        </span>
        {acc && <Link href={accountHref(acc)} className="font-bold underline shrink-0" style={{ color: 'var(--accent)' }}>View</Link>}
      </div>
    )
  }

  const cats = a.kind === 'income' ? [...incomeCategories, ...otherCategories] : [...expenseCategories, ...otherCategories]

  return (
    <div className="rounded-xl p-3" style={{ background: 'var(--input-bg)', border: '1px solid var(--card-border)' }}>
      <div className="flex items-center gap-2 mb-2.5">
        <meta.Icon className="w-4 h-4" style={{ color: meta.color }} />
        <span className="text-xs font-extrabold flex-1" style={{ color: 'var(--text-1)' }}>{meta.label}</span>
        {(a.kind === 'expense' || a.kind === 'income') && (
          <select value={a.kind} onChange={(e) => setA((p) => ({ ...p, kind: e.target.value }))} className="text-[11px] rounded-md px-1.5 py-0.5" style={boxStyle}>
            <option value="expense">Expense</option>
            <option value="income">Income</option>
          </select>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        {a.kind === 'card_statement' ? (
          <>
            <L label="Card" wide>
              <select value={a.cardId} onChange={set('cardId')} className={box} style={boxStyle}>
                <option value="">Choose card…</option>
                {cards.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </L>
            <L label="Statement date"><input type="date" value={a.statementDate || ''} onChange={set('statementDate')} className={box} style={boxStyle} /></L>
            <L label="Statement balance"><input type="number" inputMode="decimal" value={a.statementBalance ?? ''} onChange={set('statementBalance')} className={box} style={boxStyle} /></L>
            <L label="Minimum due"><input type="number" inputMode="decimal" value={a.minimumDue ?? ''} onChange={set('minimumDue')} className={box} style={boxStyle} /></L>
            <L label="Due date"><input type="date" value={a.dueDate || ''} onChange={set('dueDate')} className={box} style={boxStyle} /></L>
            <L label="Total outstanding" wide><input type="number" inputMode="decimal" value={a.totalOutstanding ?? ''} onChange={set('totalOutstanding')} className={box} style={boxStyle} placeholder="Optional" /></L>
            {a.totalOutstanding !== null && a.totalOutstanding !== '' && a.totalOutstanding !== undefined && (
              <label className="col-span-2 flex items-center gap-2 text-[11px]" style={{ color: 'var(--text-2)' }}>
                <input type="checkbox" checked={!!a.adjust} onChange={set('adjust')} />
                Correct Livio&apos;s balance to match the bank&apos;s total outstanding
              </label>
            )}
          </>
        ) : (
          <>
            <L label="Amount"><input type="number" inputMode="decimal" value={a.amount} onChange={set('amount')} className={box} style={boxStyle} /></L>
            <L label="Date"><input type="date" value={a.date} onChange={set('date')} className={box} style={boxStyle} /></L>
            {(a.kind === 'expense' || a.kind === 'income') && (
              <>
                <L label="Category">
                  <select value={a.category} onChange={set('category')} className={box} style={boxStyle}>
                    {!cats.includes(a.category) && <option value={a.category}>{a.category} (new)</option>}
                    {cats.map((c) => <option key={c}>{c}</option>)}
                  </select>
                </L>
                <L label="Account">
                  <select value={a.accountId} onChange={set('accountId')} className={box} style={boxStyle}>
                    {accounts.map((x) => <option key={x.id} value={x.id}>{x.name}{x.kind === 'credit' ? ' (card)' : ''}</option>)}
                  </select>
                </L>
                <L label="Note" wide><input value={a.description || ''} onChange={set('description')} className={box} style={boxStyle} /></L>
              </>
            )}
            {a.kind === 'card_payment' && (
              <>
                <L label="Card">
                  <select value={a.cardId} onChange={set('cardId')} className={box} style={boxStyle}>
                    <option value="">Choose…</option>
                    {cards.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </L>
                <L label="Paid from">
                  <select value={a.fromId} onChange={set('fromId')} className={box} style={boxStyle}>
                    <option value="">Choose…</option>
                    {accounts.filter((x) => x.id !== a.cardId).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                  </select>
                </L>
              </>
            )}
            {a.kind === 'transfer' && (
              <>
                <L label="From">
                  <select value={a.fromId} onChange={set('fromId')} className={box} style={boxStyle}>
                    <option value="">Choose…</option>
                    {accounts.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                  </select>
                </L>
                <L label="To">
                  <select value={a.toId} onChange={set('toId')} className={box} style={boxStyle}>
                    <option value="">Choose…</option>
                    {accounts.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                  </select>
                </L>
              </>
            )}
          </>
        )}
      </div>

      {error && <p className="mt-2 text-[11px] font-semibold" style={{ color: 'var(--danger)' }}>{error}</p>}
      <div className="mt-2.5 flex gap-2">
        <button type="button" onClick={save} className="accent-btn flex-1 flex items-center justify-center gap-1.5 py-2 text-xs">
          <Check className="w-3.5 h-3.5" /> Add
        </button>
        <button type="button" onClick={onDiscard} className="px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1"
          style={{ border: '1px solid var(--card-border)', color: 'var(--text-2)' }}>
          <X className="w-3.5 h-3.5" /> Discard
        </button>
      </div>
    </div>
  )
}
