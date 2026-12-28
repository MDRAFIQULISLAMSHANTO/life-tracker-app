'use client'

import { useRef, useState } from 'react'
import { useToast } from '../../context/ToastContext'
import { CurrencySelect, FormError, useForm } from '../../components/work/WorkForms'
import { Button, Field, Input, SegmentedControl, Select, Sheet } from '../../components/ui'
import { todayKey } from '../../lib/growthMath'
import { teamApi } from '../project/client'
import { useEntryForm } from './LedgerLink'
import { PAYOUT_KIND } from './model'

/** Agreed pay or a payment for one person. A payment can go into the payer's accounts in the same step. */
export default function PayoutForm({ project, payout, people, start, uid, onClose }) {
  const { show } = useToast()
  const { form, setForm, set, error, setError } = useForm(() => ({
    toUid: '', kind: 'paid', currency: project.currency, date: todayKey(), note: '', post: true, ...start, ...payout, amount: String(payout?.amount || start?.amount || ''),
  }))
  const [busy, setBusy] = useState(false)
  const keyRef = useRef(null)
  const entry = useEntryForm(form, 'out')
  const posting = !payout && form.kind === 'paid' && form.post && form.toUid !== uid
  const submit = async (e) => {
    e.preventDefault()
    const wrong = posting && entry.error()
    if (wrong) return setError(wrong)
    setBusy(true); setError('')
    const fields = { amount: Number(form.amount), currency: form.currency, date: form.date, note: form.note }
    try {
      if (payout) await teamApi('PATCH', `/projects/${project.id}/payouts/${payout.id}`, { version: payout.version, fields })
      else {
        keyRef.current ||= crypto.randomUUID()
        const { id } = await teamApi('POST', `/projects/${project.id}/payouts`, { fields: { ...fields, toUid: form.toUid, kind: form.kind } }, { 'Idempotency-Key': keyRef.current })
        const res = posting ? entry.post(id, { amount: fields.amount, date: form.date, projectId: project.id, description: `${people.find((p) => p.id === form.toUid)?.name || 'Team'} · ${project.name}` }) : { ok: true }
        if (!res.ok) { show(`Payment saved, but not in your accounts: ${res.error}`); return onClose() }
      }
      show('Saved')
      return onClose()
    } catch (err) {
      setError(err.message); setBusy(false)
      return undefined
    }
  }
  return (
    <Sheet open onClose={onClose} title={payout ? `Change ${PAYOUT_KIND[payout.kind].label.toLowerCase()}` : 'Pay someone'}>
      <form onSubmit={submit} className="flex flex-col gap-3.5">
        {!payout && (
          <>
            <SegmentedControl value={form.kind} onChange={(kind) => setForm((f) => ({ ...f, kind }))} options={Object.entries(PAYOUT_KIND).map(([value, k]) => ({ value, label: k.label }))} />
            <p className="text-sm" style={{ color: 'var(--text-2)' }}>{PAYOUT_KIND[form.kind].hint}. They can see it, and so can this project’s admins.</p>
            <Field label="Person" htmlFor="po-to"><Select id="po-to" value={form.toUid} onChange={set('toUid')} required><option value="">Choose…</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
          </>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Amount" htmlFor="po-amt"><Input id="po-amt" type="number" inputMode="decimal" min="0.01" step="0.01" value={form.amount} onChange={set('amount')} required /></Field>
          <Field label="Currency" htmlFor="po-cur"><CurrencySelect id="po-cur" value={form.currency} onChange={set('currency')} /></Field>
        </div>
        <Field label="Date" htmlFor="po-date"><Input id="po-date" type="date" value={form.date} onChange={set('date')} required /></Field>
        <Field label="Note" htmlFor="po-note"><Input id="po-note" value={form.note} onChange={set('note')} maxLength={300} placeholder={form.kind === 'paid' ? 'bKash, first half…' : 'For phase 1'} /></Field>
        {!payout && form.kind === 'paid' && form.toUid !== uid && (
          <>
            <label className="flex min-h-[44px] items-center gap-3 text-sm font-semibold" style={{ color: 'var(--text-1)' }}>
              <input type="checkbox" className="h-5 w-5" checked={form.post} onChange={(e) => setForm((f) => ({ ...f, post: e.target.checked }))} /> Take it out of my accounts too
            </label>
            {form.post && entry.fields}
          </>
        )}
        <FormError>{error}</FormError>
        <Button type="submit" size="lg" full disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
      </form>
    </Sheet>
  )
}
