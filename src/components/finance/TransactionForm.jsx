'use client'

import { useState } from 'react'
import { useFinance } from '../../context/FinanceContext'
import { useToast } from '../../context/ToastContext'
import ProjectSelect from '../../modules/money/ProjectSelect'
import { formatCurrency } from '../../utils/formatters'
import { Button, Field, Input, Select, Textarea } from '../ui'

/** Add one income or expense. `projectId` starts it on that project. */
export default function TransactionForm({ type, onClose, projectId: startProject = '' }) {
  const { incomeCategories, expenseCategories, accounts, addTransaction, deleteTransaction, currency, defaultEntryDate } = useFinance()
  const toast = useToast()
  const base = type === 'income' ? incomeCategories : expenseCategories
  // A project's cost is rarely food or rent, so don't start on whatever is first.
  const categories = base.length && (!startProject || base.includes('Other')) ? base : [...base, 'Other']
  const [amount, setAmount] = useState('')
  const [category, setCategory] = useState(() => (startProject ? categories.find((c) => /project|business|freelance|work/i.test(c)) || 'Other' : categories[0]))
  const [description, setDescription] = useState('')
  const [date, setDate] = useState(defaultEntryDate)
  // Same remembered account as the desktop Quick Add.
  const [accountId, setAccountId] = useState(() => {
    let last = ''
    try { last = localStorage.getItem('livio_quickadd_account') || '' } catch { /* private mode */ }
    return accounts.some((a) => a.id === last) ? last : (accounts.find((a) => a.kind !== 'credit')?.id || accounts[0]?.id || '')
  })
  const [projectId, setProjectId] = useState(startProject)
  const [error, setError] = useState('')

  const accent = type === 'income' ? 'var(--success)' : 'var(--danger)'

  const submit = (e) => {
    e.preventDefault()
    setError('')
    const r = addTransaction({ type, amount, category, description, date, accountId, projectId })
    if (!r.ok) {
      setError(r.error || 'Failed')
      return
    }
    try { localStorage.setItem('livio_quickadd_account', accountId) } catch { /* private mode */ }
    toast.show(`Added ${formatCurrency(Number(amount), currency)} · ${category}`, { actionLabel: 'Undo', onAction: () => deleteTransaction(r.tx.id) })
    onClose()
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Amount">
          <Input
            type="number"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            step="0.01"
            min="0"
            placeholder="0.00"
            inputMode="decimal"
            required
            autoFocus
          />
        </Field>
        <Field label="Category">
          <Select value={category} onChange={(e) => setCategory(e.target.value)}>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Date">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Account">
          <Select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}{a.kind === 'credit' ? ' (card)' : ''}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label="Note (optional)">
        <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Add a note…" />
      </Field>
      <ProjectSelect value={projectId} onChange={setProjectId} />
      {error && (
        <p className="text-xs font-semibold" style={{ color: 'var(--danger)' }}>
          {error}
        </p>
      )}
      <Button type="submit" size="lg" full style={{ background: accent, color: '#fff' }}>
        Add {type === 'income' ? 'income' : 'expense'}
      </Button>
    </form>
  )
}
