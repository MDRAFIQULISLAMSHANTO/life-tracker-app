'use client'

import { useState } from 'react'
import { Plus, Trash2, X } from 'lucide-react'
import { useFinance } from '../../context/FinanceContext'
import { PROJECT_STATUS, clientName, useWork } from '../../context/WorkContext'
import { addDays, todayKey } from '../../lib/growthMath'
import { invoiceMoney, invoiceTotals, lineTotal } from '../../lib/invoice'
import { CURRENCY_OPTIONS } from '../../utils/currencyOptions'
import { useMoneyProjects } from '../../modules/money/useMoneyProjects'
import { Button, Field, Input, Select, Sheet, Textarea } from '../ui'

/*
 * Every sheet here is mounted only while open (`{open && <XSheet/>}`), so its
 * fields start from props and never show the previous record.
 */

export function useForm(initial) {
  const [form, setForm] = useState(initial)
  const [error, setError] = useState('')
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))
  return { form, setForm, set, error, setError }
}

export const FormError = ({ children }) => (children ? <p role="alert" className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>{children}</p> : null)

export function CurrencySelect(props) {
  return <Select {...props}>{CURRENCY_OPTIONS.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}</Select>
}

export function ClientFormSheet({ client, onClose, onSaved }) {
  const { saveClient, deleteClient } = useWork()
  const { form, set, error, setError } = useForm({ name: '', company: '', email: '', phone: '', address: '', ...client })
  const submit = (e) => {
    e.preventDefault()
    // A sheet opened from another form sits inside it in React's tree, so its submit would bubble there too.
    e.stopPropagation()
    const res = saveClient(form)
    if (!res.ok) return setError(res.error)
    onSaved?.(res.client)
    return onClose()
  }
  const remove = () => {
    if (!window.confirm(`Delete ${clientName(client)}?`)) return
    const res = deleteClient(client.id)
    if (res.ok) onClose()
    else setError(res.error)
  }
  return (
    <Sheet open onClose={onClose} title={client ? 'Edit client' : 'New client'}>
      <form onSubmit={submit} className="flex flex-col gap-3.5">
        <Field label="Company" htmlFor="cl-company"><Input id="cl-company" value={form.company} onChange={set('company')} placeholder="Acme Ltd" /></Field>
        <Field label="Contact person" htmlFor="cl-name"><Input id="cl-name" value={form.name} onChange={set('name')} /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Email" htmlFor="cl-email"><Input id="cl-email" type="email" value={form.email} onChange={set('email')} /></Field>
          <Field label="Phone / WhatsApp" htmlFor="cl-phone"><Input id="cl-phone" type="tel" value={form.phone} onChange={set('phone')} placeholder="+880 1…" /></Field>
        </div>
        <Field label="Address" htmlFor="cl-address"><Textarea id="cl-address" value={form.address} onChange={set('address')} rows={2} /></Field>
        <FormError>{error}</FormError>
        <Button type="submit" size="lg" full>{client ? 'Save client' : 'Add client'}</Button>
        {client && <Button variant="danger" full onClick={remove}><Trash2 className="h-4 w-4" /> Delete client</Button>}
      </form>
    </Sheet>
  )
}

/** Pick a client, or add one without losing the form you're in. */
export function ClientPicker({ value, onChange, id }) {
  const { clients } = useWork()
  const [adding, setAdding] = useState(false)
  return (
    <>
      <div className="flex gap-2">
        <Select id={id} value={value || ''} onChange={(e) => onChange(e.target.value)}>
          <option value="">Choose a client…</option>
          {clients.map((c) => <option key={c.id} value={c.id}>{clientName(c)}</option>)}
        </Select>
        <Button variant="secondary" onClick={() => setAdding(true)} aria-label="New client"><Plus className="h-4 w-4" /></Button>
      </div>
      {adding && <ClientFormSheet onClose={() => setAdding(false)} onSaved={(c) => onChange(c.id)} />}
    </>
  )
}

export function ProjectFormSheet({ project, onClose, onSaved }) {
  const { saveProject } = useWork()
  const { currency } = useFinance()
  const { form, setForm, set, error, setError } = useForm({
    name: '', clientId: '', status: 'active', description: '', currency, startDate: todayKey(), dueDate: '', ...project, price: project?.price || '',
  })
  const submit = (e) => {
    e.preventDefault()
    const res = saveProject(form)
    if (!res.ok) return setError(res.error)
    onSaved?.(res.project)
    return onClose()
  }
  return (
    <Sheet open onClose={onClose} title={project ? 'Edit project' : 'New project'}>
      <form onSubmit={submit} className="flex flex-col gap-3.5">
        <Field label="Project name" htmlFor="pr-name"><Input id="pr-name" value={form.name} onChange={set('name')} placeholder="Website redesign" required /></Field>
        <Field label="Client" htmlFor="pr-client" hint="Optional. You need one to send invoices."><ClientPicker id="pr-client" value={form.clientId} onChange={(clientId) => setForm((f) => ({ ...f, clientId }))} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Agreed price" htmlFor="pr-price"><Input id="pr-price" type="number" inputMode="decimal" min="0" step="0.01" value={form.price} onChange={set('price')} placeholder="0.00" /></Field>
          <Field label="Currency" htmlFor="pr-cur"><CurrencySelect id="pr-cur" value={form.currency} onChange={set('currency')} /></Field>
          <Field label="Start" htmlFor="pr-start"><Input id="pr-start" type="date" value={form.startDate} onChange={set('startDate')} /></Field>
          <Field label="Deadline" htmlFor="pr-due"><Input id="pr-due" type="date" value={form.dueDate} onChange={set('dueDate')} /></Field>
        </div>
        <Field label="Status" htmlFor="pr-status">
          <Select id="pr-status" value={form.status} onChange={set('status')}>{Object.entries(PROJECT_STATUS).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}</Select>
        </Field>
        <Field label="Scope / notes" htmlFor="pr-desc"><Textarea id="pr-desc" value={form.description} onChange={set('description')} rows={3} /></Field>
        <FormError>{error}</FormError>
        <Button type="submit" size="lg" full>{project ? 'Save project' : 'Create project'}</Button>
      </form>
    </Sheet>
  )
}

export function ProfileFormSheet({ onClose, onSaved }) {
  const { profile, saveProfile } = useWork()
  const { form, set, error, setError } = useForm(profile)
  const submit = (e) => {
    e.preventDefault()
    if (!form.name.trim() && !form.company.trim()) return setError('Enter your name or business name.')
    saveProfile(form)
    onClose()
    return onSaved?.()
  }
  return (
    <Sheet open onClose={onClose} title="Your invoice details">
      <form onSubmit={submit} className="flex flex-col gap-3.5">
        <p className="text-sm" style={{ color: 'var(--text-2)' }}>Shown on every invoice, so clients know who it’s from and how to pay.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Your name" htmlFor="me-name"><Input id="me-name" value={form.name} onChange={set('name')} /></Field>
          <Field label="Business name" htmlFor="me-company"><Input id="me-company" value={form.company} onChange={set('company')} /></Field>
          <Field label="Email" htmlFor="me-email"><Input id="me-email" type="email" value={form.email} onChange={set('email')} /></Field>
          <Field label="Phone" htmlFor="me-phone"><Input id="me-phone" type="tel" value={form.phone} onChange={set('phone')} /></Field>
        </div>
        <Field label="Address" htmlFor="me-address"><Textarea id="me-address" value={form.address} onChange={set('address')} rows={2} /></Field>
        <Field label="How to pay you" htmlFor="me-pay"><Textarea id="me-pay" value={form.paymentDetails} onChange={set('paymentDetails')} rows={3} placeholder={'Bank, account name and number\nbKash / Nagad number'} /></Field>
        <Field label="Usual notes" htmlFor="me-notes" hint="Filled in on each new invoice"><Textarea id="me-notes" value={form.defaultNotes} onChange={set('defaultNotes')} rows={2} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Number starts with" htmlFor="me-prefix"><Input id="me-prefix" value={form.invoicePrefix} onChange={set('invoicePrefix')} /></Field>
          <Field label="Days to pay" htmlFor="me-days"><Input id="me-days" type="number" min="0" max="365" value={form.dueDays} onChange={set('dueDays')} /></Field>
        </div>
        <FormError>{error}</FormError>
        <Button type="submit" size="lg" full>Save details</Button>
      </form>
    </Sheet>
  )
}

let lineKey = 0
const newLine = (l = {}) => ({ id: `ln_${Date.now()}_${lineKey++}`, description: '', qty: 1, rate: '', ...l })

/** `project` pre-fills the client, currency and whatever part of the price isn't invoiced yet. */
export function InvoiceFormSheet({ invoice, project, onClose, onSaved }) {
  const { profile, invoices, saveInvoice, suggestedNumber } = useWork()
  const projects = useMoneyProjects()
  const { currency } = useFinance()
  const { form, setForm, set, error, setError } = useForm(() => {
    if (invoice) return { ...invoice, discount: invoice.discount || '', taxPct: invoice.taxPct || '' }
    const billed = invoices.filter((i) => i.projectId === project?.id && i.status !== 'cancelled' && i.currency === project?.currency)
      .reduce((s, i) => s + invoiceTotals(i).total, 0)
    const left = project ? Math.max(0, Math.round((project.price - billed) * 100) / 100) : 0
    return {
      number: suggestedNumber, title: project?.name || '', clientId: project?.clientId || '', projectId: project?.id || '',
      currency: project?.currency || currency, issueDate: todayKey(), dueDate: addDays(todayKey(), profile.dueDays),
      lines: [newLine({ description: project?.name || '', rate: left || '' })], discount: '', taxPct: '', notes: profile.defaultNotes,
    }
  })
  const setLine = (id, key) => (e) => setForm((f) => ({ ...f, lines: f.lines.map((l) => (l.id === id ? { ...l, [key]: e.target.value } : l)) }))
  const t = invoiceTotals({ ...form, payments: invoice?.payments })
  const submit = (e) => {
    e.preventDefault()
    const res = saveInvoice(form)
    if (!res.ok) return setError(res.error)
    onSaved?.(res.invoice)
    return onClose()
  }
  const pickProject = (e) => {
    const p = projects.find((x) => x.id === e.target.value)
    setForm((f) => ({ ...f, projectId: p?.id || '', clientId: p?.clientId || f.clientId, currency: p && !invoice ? p.currency : f.currency, title: f.title || p?.name || '' }))
  }
  return (
    <Sheet open onClose={onClose} title={invoice ? `Edit ${invoice.number}` : 'New invoice'} maxWidth={680}>
      <form onSubmit={submit} className="flex flex-col gap-3.5">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Project" htmlFor="in-project">
            <Select id="in-project" value={form.projectId || ''} onChange={pickProject}>
              <option value="">No project</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </Field>
          <Field label="Client" htmlFor="in-client"><ClientPicker id="in-client" value={form.clientId} onChange={(clientId) => setForm((f) => ({ ...f, clientId }))} /></Field>
          <Field label="Invoice number" htmlFor="in-number"><Input id="in-number" value={form.number} onChange={set('number')} required /></Field>
          <Field label="Currency" htmlFor="in-cur"><CurrencySelect id="in-cur" value={form.currency} onChange={set('currency')} /></Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Invoice date" htmlFor="in-date"><Input id="in-date" type="date" value={form.issueDate} onChange={set('issueDate')} required /></Field>
          <Field label="Due date" htmlFor="in-due"><Input id="in-due" type="date" value={form.dueDate} onChange={set('dueDate')} /></Field>
        </div>
        <Field label="For" htmlFor="in-title"><Input id="in-title" value={form.title} onChange={set('title')} placeholder="Website redesign, phase 1" /></Field>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1.5 text-sm font-bold" style={{ color: 'var(--text-1)' }}>Items</legend>
          {form.lines.map((l, i) => (
            <div key={l.id} className="flex flex-col gap-2 rounded-xl p-3" style={{ border: '1px solid var(--card-border)' }}>
              <div className="flex gap-2">
                <Input value={l.description} onChange={setLine(l.id, 'description')} placeholder="What was done" aria-label={`Item ${i + 1} description`} />
                {form.lines.length > 1 && (
                  <Button variant="ghost" aria-label={`Remove item ${i + 1}`} onClick={() => setForm((f) => ({ ...f, lines: f.lines.filter((x) => x.id !== l.id) }))}><X className="h-4 w-4" /></Button>
                )}
              </div>
              <div className="grid grid-cols-[5rem_1fr_auto] items-center gap-2">
                <Input type="number" inputMode="decimal" min="0" step="0.01" value={l.qty} onChange={setLine(l.id, 'qty')} aria-label={`Item ${i + 1} quantity`} />
                <Input type="number" inputMode="decimal" min="0" step="0.01" value={l.rate} onChange={setLine(l.id, 'rate')} placeholder="Rate" aria-label={`Item ${i + 1} rate`} />
                <span className="text-sm font-bold tabular-nums" style={{ color: 'var(--text-1)' }}>{invoiceMoney(lineTotal(l), form.currency)}</span>
              </div>
            </div>
          ))}
          <Button variant="secondary" onClick={() => setForm((f) => ({ ...f, lines: [...f.lines, newLine()] }))}><Plus className="h-4 w-4" /> Add item</Button>
        </fieldset>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Discount (amount)" htmlFor="in-disc"><Input id="in-disc" type="number" inputMode="decimal" min="0" step="0.01" value={form.discount} onChange={set('discount')} placeholder="0" /></Field>
          <Field label="Tax / VAT %" htmlFor="in-tax"><Input id="in-tax" type="number" inputMode="decimal" min="0" max="100" step="0.01" value={form.taxPct} onChange={set('taxPct')} placeholder="0" /></Field>
        </div>
        <Field label="Notes" htmlFor="in-notes"><Textarea id="in-notes" value={form.notes} onChange={set('notes')} rows={2} /></Field>
        <p className="flex justify-between text-base font-extrabold tabular-nums" style={{ color: 'var(--text-1)' }}><span>Total</span><span>{invoiceMoney(t.total, form.currency)}</span></p>
        <FormError>{error}</FormError>
        <Button type="submit" size="lg" full>{invoice ? 'Save invoice' : 'Create invoice'}</Button>
      </form>
    </Sheet>
  )
}

/** Money came in: settle the invoice and, unless told not to, add the income to the ledger. */
export function PaymentSheet({ invoice, onClose }) {
  const { addPayment } = useWork()
  const { accounts, currency, incomeCategories, addTransaction, deleteTransaction } = useFinance()
  const { balance } = invoiceTotals(invoice)
  const cash = accounts.filter((a) => a.kind !== 'credit')
  const foreign = invoice.currency !== currency
  const { form, setForm, set, error, setError } = useForm({
    amount: String(balance), date: todayKey(), note: '', post: cash.length > 0, accountId: cash[0]?.id || '', received: '',
    category: incomeCategories.includes('Freelance') ? 'Freelance' : incomeCategories[0] || 'Other',
  })
  const submit = (e) => {
    e.preventDefault()
    let txId = null
    if (form.post) {
      const res = addTransaction({
        type: 'income', amount: foreign ? form.received : form.amount, category: form.category, date: form.date, accountId: form.accountId,
        description: `${invoice.number} · ${clientName(invoice.billTo)}`, projectId: invoice.projectId,
      })
      if (!res.ok) return setError(foreign ? `Enter how much arrived in ${currency}.` : res.error)
      txId = res.tx.id
    }
    const res = addPayment(invoice.id, { ...form, txId })
    if (!res.ok) {
      if (txId) deleteTransaction(txId)
      return setError(res.error)
    }
    return onClose()
  }
  return (
    <Sheet open onClose={onClose} title="Record payment">
      <form onSubmit={submit} className="flex flex-col gap-3.5">
        <div className="grid grid-cols-2 gap-3">
          <Field label={`Amount (${invoice.currency})`} htmlFor="pay-amt" hint={`${invoiceMoney(balance, invoice.currency)} due`}><Input id="pay-amt" type="number" inputMode="decimal" min="0.01" max={balance} step="0.01" value={form.amount} onChange={set('amount')} required /></Field>
          <Field label="Date" htmlFor="pay-date"><Input id="pay-date" type="date" value={form.date} onChange={set('date')} required /></Field>
        </div>
        <Field label="Note" htmlFor="pay-note"><Input id="pay-note" value={form.note} onChange={set('note')} placeholder="Bank transfer, bKash…" /></Field>
        <label className="flex min-h-[44px] items-center gap-3 text-sm font-semibold" style={{ color: 'var(--text-1)' }}>
          <input type="checkbox" className="h-5 w-5" checked={form.post} onChange={(e) => setForm((f) => ({ ...f, post: e.target.checked }))} />
          Add to my ledger as income
        </label>
        {form.post && (
          <div className="grid grid-cols-2 gap-3">
            {foreign && <div className="col-span-2"><Field label={`Received in ${currency}`} htmlFor="pay-local" hint={`Your ledger is in ${currency}, so enter what actually arrived`}><Input id="pay-local" type="number" inputMode="decimal" min="0.01" step="0.01" value={form.received} onChange={set('received')} required /></Field></div>}
            <Field label="Into account" htmlFor="pay-acc"><Select id="pay-acc" value={form.accountId} onChange={set('accountId')}>{cash.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field>
            <Field label="Category" htmlFor="pay-cat"><Select id="pay-cat" value={form.category} onChange={set('category')}>{incomeCategories.map((c) => <option key={c} value={c}>{c}</option>)}</Select></Field>
          </div>
        )}
        <FormError>{error}</FormError>
        <Button type="submit" size="lg" full>Record payment</Button>
      </form>
    </Sheet>
  )
}
