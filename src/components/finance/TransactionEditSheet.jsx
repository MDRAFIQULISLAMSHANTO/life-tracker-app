'use client'

/**
 * Correcting an existing entry.
 *
 * Until now a transaction could only be added or deleted, so fixing a
 * mistyped amount meant deleting the row and retyping it — losing the
 * original date and account in the process. One sheet serves income and
 * expenses; the category list follows the entry's own type.
 */

import { useEffect, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { useFinance } from '../../context/FinanceContext'
import { useToast } from '../../context/ToastContext'
import ProjectSelect from '../../modules/money/ProjectSelect'
import { Button, Field, Input, Select, Sheet, Textarea } from '../ui'

export default function TransactionEditSheet({ open, tx, onClose }) {
  const {
    updateTransaction,
    deleteTransaction,
    restoreTransactions,
    accounts,
    expenseCategories,
    incomeCategories,
    otherCategories,
  } = useFinance()
  const toast = useToast()

  const [amount, setAmount] = useState('')
  const [category, setCategory] = useState('')
  const [description, setDescription] = useState('')
  const [date, setDate] = useState('')
  const [accountId, setAccountId] = useState('')
  const [projectId, setProjectId] = useState('')
  const [error, setError] = useState('')

  // Refill on every open so editing one row then another never shows the
  // previous row's values.
  useEffect(() => {
    if (!open || !tx) return
    setAmount(String(tx.amount ?? ''))
    setCategory(tx.category || '')
    setDescription(tx.description || '')
    setDate(tx.date || '')
    setAccountId(tx.accountId || accounts[0]?.id || '')
    setProjectId(tx.projectId || '')
    setError('')
  }, [open, tx, accounts])

  if (!tx) return null

  const categories =
    tx.type === 'income'
      ? [...incomeCategories, ...otherCategories]
      : [...expenseCategories, ...otherCategories]

  // Linked entries edit their source; say what an edit will touch.
  const isLoan = !!tx.sourceLoanId
  const isTransfer = !!tx.transferId || tx.category === 'Transfer'
  const linkNote = isLoan
    ? 'This entry comes from a loan — saving updates the loan itself.'
    : isTransfer
      ? 'One side of a transfer — amount and date change on both sides.'
      : tx.emiId
        ? 'On EMI — the plan follows the new amount and date.'
        : tx.sourceEmiId
          ? 'Posted by a card EMI plan.'
          : ''
  const lockCategory = isLoan || isTransfer

  const submit = (e) => {
    e.preventDefault()
    const res = updateTransaction(tx.id, { amount, ...(lockCategory ? {} : { category, projectId }), description, date, accountId })
    if (!res.ok) {
      setError(res.error || 'Could not save.')
      return
    }
    onClose()
  }

  const remove = () => {
    const res = deleteTransaction(tx.id)
    onClose()
    if (res?.removed?.length) toast.show('Entry deleted', { actionLabel: 'Undo', onAction: () => restoreTransactions(res.removed) })
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={tx.type === 'income' ? 'Edit income' : 'Edit expense'}
    >
      {(
        <form onSubmit={submit} className="flex flex-col gap-3.5">
          {linkNote && (
            <p className="text-xs rounded-xl px-3 py-2" style={{ background: 'var(--input-bg)', color: 'var(--text-2)', border: '1px solid var(--card-border)' }}>{linkNote}</p>
          )}
          <Field label="Amount">
            <Input
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
          </Field>

          {!lockCategory && <Field label="Category">
            <Select value={category} onChange={(e) => setCategory(e.target.value)}>
              {/* The saved category may have since been removed from settings —
                  keep it selectable so editing can't silently reassign it. */}
              {!categories.includes(category) && category && (
                <option value={category}>{category}</option>
              )}
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </Field>}

          <div className="grid grid-cols-2 gap-3">
            <Field label="Date">
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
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

          <Field label="Note">
            <Textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Field>

          {!lockCategory && <ProjectSelect value={projectId} onChange={setProjectId} />}

          {error && (
            <p className="text-xs font-semibold" style={{ color: 'var(--danger)' }}>
              {error}
            </p>
          )}

          <Button type="submit" size="lg" full>
            Save changes
          </Button>
          <Button type="button" variant="danger" onClick={remove} full>
            <Trash2 className="h-4 w-4" /> Delete entry
          </Button>
        </form>
      )}
    </Sheet>
  )
}
