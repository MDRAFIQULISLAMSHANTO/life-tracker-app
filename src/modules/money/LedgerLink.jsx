'use client'

import { useState } from 'react'
import { Check, Plus, RefreshCw } from 'lucide-react'
import { useFinance } from '../../context/FinanceContext'
import { FormError, useForm } from '../../components/work/WorkForms'
import { Button, Field, Input, Select, Sheet } from '../../components/ui'
import { entryId } from './model'

const guess = (list, words) => list.find((c) => words.test(c)) || list[0] || 'Other'

/** Fields shared by "record a payment" and "add it to my accounts". `side` is out for the payer, in for the person paid. */
export function useEntryForm(payout, side) {
  const { accounts, currency, incomeCategories, expenseCategories, addTransaction } = useFinance()
  const cash = accounts.filter((a) => a.kind !== 'credit')
  const categories = side === 'in' ? incomeCategories : expenseCategories
  const { form, set } = useForm({ accountId: cash[0]?.id || '', category: guess(categories, side === 'in' ? /freelance|project|salary/i : /project|business|work|freelance/i), local: '' })
  const foreign = payout.currency !== currency
  const error = () => (foreign && !(Number(form.local) > 0) ? `Enter the amount in ${currency}.` : !form.accountId ? 'Add an account in Accounting first.' : null)
  const post = (id, { amount, date, projectId, description }) => addTransaction({
    id: entryId(id, side), projectId, type: side === 'in' ? 'income' : 'expense', amount: foreign ? form.local : amount, date, description, accountId: form.accountId, category: form.category,
  })
  const fields = (
    <div className="grid grid-cols-2 gap-3">
      {foreign && <div className="col-span-2"><Field label={`Amount in ${currency}`} htmlFor="le-local" hint={`Your accounts are in ${currency}`}><Input id="le-local" type="number" inputMode="decimal" min="0.01" step="0.01" value={form.local} onChange={set('local')} required /></Field></div>}
      <Field label={side === 'in' ? 'Into account' : 'From account'} htmlFor="le-acc"><Select id="le-acc" value={form.accountId} onChange={set('accountId')}>{cash.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field>
      <Field label="Category" htmlFor="le-cat"><Select id="le-cat" value={form.category} onChange={set('category')}>{(categories.length ? categories : ['Other']).map((c) => <option key={c} value={c}>{c}</option>)}</Select></Field>
    </div>
  )
  return { fields, error, post }
}

function AddSheet({ payout, side, projectId, description, onClose }) {
  const entry = useEntryForm(payout, side)
  const [error, setError] = useState('')
  const submit = (e) => {
    e.preventDefault()
    const wrong = entry.error()
    if (wrong) return setError(wrong)
    const res = entry.post(payout.id, { amount: payout.amount, date: payout.date, projectId, description })
    return res.ok ? onClose() : setError(res.error)
  }
  return (
    <Sheet open onClose={onClose} title={side === 'in' ? 'Add to my accounts as income' : 'Add to my accounts as a cost'}>
      <form onSubmit={submit} className="flex flex-col gap-3.5">
        {entry.fields}
        <FormError>{error}</FormError>
        <Button type="submit" size="lg" full>Add</Button>
      </form>
    </Sheet>
  )
}

/**
 * Is this payment in my own accounts, and does it still say the same? Only the
 * two people it concerns ever see this: the payer and the person paid.
 */
export default function LedgerLink({ payout, uid, projectId, description }) {
  const { transactions, currency, updateTransaction, deleteTransaction } = useFinance()
  const [adding, setAdding] = useState(false)
  const side = payout.toUid === uid ? 'in' : payout.createdBy === uid ? 'out' : null
  if (payout.kind !== 'paid' || !side) return null
  const entry = transactions.find((t) => t.id === entryId(payout.id, side))
  if (payout.trashed) return entry ? <Button size="sm" variant="secondary" onClick={() => deleteTransaction(entry.id)}>Remove from my accounts</Button> : null
  if (!entry) {
    return (
      <>
        <Button size="sm" variant="secondary" onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Add to my accounts</Button>
        {adding && <AddSheet payout={payout} side={side} projectId={projectId} description={description} onClose={() => setAdding(false)} />}
      </>
    )
  }
  const same = entry.date === payout.date && (payout.currency !== currency || entry.amount === payout.amount)
  if (same) return <span className="inline-flex items-center gap-1 text-xs font-semibold" style={{ color: 'var(--success)' }}><Check className="h-3.5 w-3.5" aria-hidden /> In your accounts</span>
  return <Button size="sm" variant="secondary" onClick={() => updateTransaction(entry.id, { date: payout.date, ...(payout.currency === currency ? { amount: payout.amount } : {}) })}><RefreshCw className="h-4 w-4" /> Update my accounts</Button>
}
