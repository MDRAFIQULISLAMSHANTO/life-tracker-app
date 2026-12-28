'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { collection, query, where } from 'firebase/firestore'
import { Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react'
import InvoiceList from '../../components/work/InvoiceList'
import { ClientPicker, CurrencySelect, InvoiceFormSheet, useForm } from '../../components/work/WorkForms'
import { Badge, Button, Card, Field, Input, Sheet, StatTile } from '../../components/ui'
import { usePrivacy } from '../../context/PrivacyContext'
import { useToast } from '../../context/ToastContext'
import { clientName, useWork } from '../../context/WorkContext'
import { db } from '../../lib/firebase'
import { formatInvoiceDate, formatSums, invoiceMoney, invoiceTotals } from '../../lib/invoice'
import { can } from '../people/permissions'
import { teamApi, useLive } from '../project/client'
import LedgerLink from './LedgerLink'
import PayoutForm from './PayoutForm'
import ProjectCash from './ProjectCash'
import { PAYOUT_KIND, mayPay, payBalances } from './model'
import { useMoneyProjects } from './useMoneyProjects'

const heading = 'text-lg font-extrabold'
const strong = { color: 'var(--text-1)' }
const soft = { color: 'var(--text-2)' }

function DealSheet({ deal, onClose }) {
  const { saveDeal } = useWork()
  const { form, setForm, set } = useForm({ clientId: deal.clientId || '', price: deal.price || '', currency: deal.currency })
  const submit = (e) => { e.preventDefault(); saveDeal({ id: deal.id, ...form }); onClose() }
  return (
    <Sheet open onClose={onClose} title="Client and price">
      <form onSubmit={submit} className="flex flex-col gap-3.5">
        <p className="text-sm" style={soft}>Only you can see this. Nobody else in the project can.</p>
        <Field label="Client" htmlFor="dl-client"><ClientPicker id="dl-client" value={form.clientId} onChange={(clientId) => setForm((f) => ({ ...f, clientId }))} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Agreed price" htmlFor="dl-price"><Input id="dl-price" type="number" inputMode="decimal" min="0" step="0.01" value={form.price} onChange={set('price')} placeholder="0.00" /></Field>
          <Field label="Currency" htmlFor="dl-cur"><CurrencySelect id="dl-cur" value={form.currency} onChange={set('currency')} /></Field>
        </div>
        <Button type="submit" size="lg" full>Save</Button>
      </form>
    </Sheet>
  )
}

/** The client side: only for the project's owner, from their own private records. */
function ClientMoney({ deal }) {
  const router = useRouter()
  const { invoices, clients } = useWork()
  const { mask } = usePrivacy()
  const [sheet, setSheet] = useState(null)
  const own = invoices.filter((i) => i.projectId === deal.id).sort((a, b) => b.issueDate.localeCompare(a.issueDate))
  const live = own.filter((i) => i.status !== 'cancelled').map((i) => ({ currency: i.currency, ...invoiceTotals(i) }))
  const sum = (key) => mask(formatSums(live.map((i) => ({ currency: i.currency, amount: i[key] })), deal.currency))
  const client = clients.find((c) => c.id === deal.clientId)
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm" style={soft}>Client: <strong style={strong}>{clientName(client) || 'not set'}</strong></p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => setSheet('deal')}><Pencil className="h-4 w-4" /> Client and price</Button>
          <Button size="sm" onClick={() => setSheet('invoice')}><Plus className="h-4 w-4" /> New invoice</Button>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Agreed price" value={deal.price ? mask(invoiceMoney(deal.price, deal.currency)) : 'Not set'} />
        <StatTile label="Invoiced" value={sum('total')} />
        <StatTile label="Received" value={sum('paid')} tone="positive" />
        <StatTile label="Client owes" value={sum('balance')} />
      </div>
      {own.length > 0 && <Card className="flex flex-col gap-3"><h2 className={heading} style={strong}>Invoices</h2><InvoiceList invoices={own} /></Card>}
      {sheet === 'deal' && <DealSheet deal={deal} onClose={() => setSheet(null)} />}
      {sheet === 'invoice' && <InvoiceFormSheet project={deal} onClose={() => setSheet(null)} onSaved={(i) => router.push(`/dashboard/invoices/${i.id}`)} />}
    </>
  )
}

/** What people earn. Most people see only their own. */
function PeopleMoney({ project, me, isSuper, uid, people, members, nameOf }) {
  const { show } = useToast()
  const { mask } = usePrivacy()
  const [sheet, setSheet] = useState(null)
  const seesAll = isSuper || me?.perms?.payouts?.scope === 'all'
  const seesRemoved = isSuper || (seesAll && can(me, 'payouts', 'delete'))
  const live = useLive(`payouts:${project.id}:${uid}:${seesAll}:${seesRemoved}`, () => query(collection(db, 'projects', project.id, 'payouts'),
    ...(seesRemoved ? [] : [where('trashed', '==', false)]), ...(seesAll ? [] : [where('toUid', '==', uid)])))
  const may = (action, toUid) => !project.trashed && mayPay({ uid, me, isSuper }, action, toUid)
  const rows = [...(live.data || [])].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
  const balances = payBalances(rows).sort((a, b) => b.owed - a.owed)
  const adder = isSuper || can(me, 'payouts', 'create')
  // People who left can still be owed money.
  const payable = (members.data || people).filter((p) => (p.status === 'active' || balances.some((b) => b.toUid === p.id)) && may('create', p.id))
  const money = (n, c) => mask(invoiceMoney(n, c))
  const change = async (p, restore) => {
    if (!restore && !window.confirm('Remove this from the project’s records? You can put it back.')) return
    try {
      await teamApi(restore ? 'PATCH' : 'DELETE', `/projects/${project.id}/payouts/${p.id}`, { version: p.version, ...(restore ? { restore: true } : {}) })
      show(restore ? 'Put back' : 'Removed')
    } catch (e) { show(e.message) }
  }
  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className={heading} style={strong}>{seesAll ? 'Pay for people' : 'Your pay'}</h2>
        {adder && !project.trashed && <Button size="sm" onClick={() => setSheet({})}><Plus className="h-4 w-4" /> Pay someone</Button>}
      </div>
      {live.error && <p role="alert" className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>Could not load the payments. Check your connection.</p>}
      {!live.loading && !live.error && rows.length === 0 && <p className="text-sm" style={soft}>{seesAll ? 'Nothing written down yet. Add what each person earns, then each payment.' : 'Nothing written down yet. Your agreed pay and payments will show here.'}</p>}
      {balances.length > 0 && (
        <ul className="grid gap-2 sm:grid-cols-2">
          {balances.map((b) => (
            <li key={`${b.toUid}${b.currency}`} className="flex items-center justify-between gap-3 rounded-xl p-3" style={{ background: 'var(--input-bg)' }}>
              <span className="min-w-0">
                <span className="block truncate text-sm font-bold" style={strong}>{b.toUid === uid ? 'You' : nameOf(b.toUid)}</span>
                <span className="block text-xs tabular-nums" style={soft}>{b.agreed ? `${money(b.paid, b.currency)} paid of ${money(b.agreed, b.currency)}` : `${money(b.paid, b.currency)} paid`}</span>
              </span>
              {b.owed > 0
                ? <span className="flex shrink-0 flex-col items-end gap-1"><strong className="text-sm tabular-nums" style={strong}>{money(b.owed, b.currency)} left</strong>{may('create', b.toUid) && <Button size="sm" variant="secondary" onClick={() => setSheet({ start: { toUid: b.toUid, currency: b.currency, amount: b.owed } })}>Pay</Button>}</span>
                : b.agreed > 0 && <Badge color="var(--success)">Paid in full</Badge>}
            </li>
          ))}
        </ul>
      )}
      {rows.length > 0 && (
        <ul className="flex flex-col">
          {rows.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t py-3" style={{ borderColor: 'var(--card-border)', opacity: p.trashed ? 0.65 : 1 }}>
              <span className="min-w-[10rem] flex-1">
                <span className="block text-sm font-semibold" style={strong}>{PAYOUT_KIND[p.kind].label}{seesAll && ` · ${nameOf(p.toUid)}`}{p.trashed && ' · removed'}</span>
                <span className="block break-words text-xs" style={soft}>{formatInvoiceDate(p.date)}{p.note && ` · ${p.note}`}</span>
              </span>
              <strong className="text-sm tabular-nums" style={{ ...strong, textDecoration: p.trashed ? 'line-through' : undefined }}>{money(p.amount, p.currency)}</strong>
              <LedgerLink payout={p} uid={uid} projectId={project.id} description={p.toUid === uid ? `Pay · ${project.name}` : `${nameOf(p.toUid)} · ${project.name}`} />
              {p.trashed ? may('delete', p.toUid) && <Button size="sm" variant="ghost" onClick={() => change(p, true)}><RotateCcw className="h-4 w-4" /> Put back</Button> : (
                <span className="flex">
                  {may('edit', p.toUid) && <Button size="sm" variant="ghost" aria-label="Change" onClick={() => setSheet({ payout: p })}><Pencil className="h-4 w-4" /></Button>}
                  {may('delete', p.toUid) && <Button size="sm" variant="ghost" aria-label="Remove" onClick={() => change(p, false)}><Trash2 className="h-4 w-4" /></Button>}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {sheet && <PayoutForm project={project} {...sheet} people={payable} uid={uid} onClose={() => setSheet(null)} />}
    </Card>
  )
}

export default function MoneyTab(props) {
  const deal = useMoneyProjects().find((p) => p.id === props.project.id)
  return (
    <div className="space-y-4">
      {deal && <ClientMoney deal={deal} />}
      <div className={`grid items-start gap-4 ${deal ? 'lg:grid-cols-[3fr_2fr]' : ''}`}>
        <PeopleMoney {...props} />
        {deal && <ProjectCash projectId={deal.id} />}
      </div>
    </div>
  )
}
