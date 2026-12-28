'use client'

import { Suspense, useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { FileText, Plus, Settings2 } from 'lucide-react'
import { useAuth } from '../../../context/AuthContext'
import { useFinance } from '../../../context/FinanceContext'
import { usePrivacy } from '../../../context/PrivacyContext'
import { clientName, useWork } from '../../../context/WorkContext'
import { todayKey } from '../../../lib/growthMath'
import { INVOICE_STATUS, formatSums, invoiceStatus, invoiceTotals } from '../../../lib/invoice'
import { Button, Card, EmptyState, Input, PageHeader, Select, StatTile } from '../../../components/ui'
import InvoiceList from '../../../components/work/InvoiceList'
import { InvoiceFormSheet, ProfileFormSheet } from '../../../components/work/WorkForms'

// useSearchParams needs a Suspense boundary on a statically rendered route.
export default function InvoicesPage() {
  return <Suspense fallback={null}><Invoices /></Suspense>
}

const UNPAID = ['sent', 'partial', 'overdue']

function Invoices() {
  const params = useSearchParams()
  const router = useRouter()
  const { user, loading } = useAuth()
  const { currency } = useFinance()
  const { mask } = usePrivacy()
  const { invoices, profile } = useWork()
  const [sheet, setSheet] = useState(null)
  const [filter, setFilter] = useState('all')
  const [q, setQ] = useState('')
  const today = todayKey()
  const linkStatus = params.get('status') || 'all'
  const linkQuery = params.get('q') || ''
  // Dashboards link here with a filter already chosen.
  useEffect(() => { setFilter(linkStatus === 'unpaid' || INVOICE_STATUS[linkStatus] ? linkStatus : 'all'); setQ(linkQuery) }, [linkStatus, linkQuery])

  const rows = useMemo(() => invoices.map((i) => ({ i, status: invoiceStatus(i, today), t: invoiceTotals(i) })), [invoices, today])
  const visible = rows
    .filter((r) => (filter === 'all' || r.status === filter || (filter === 'unpaid' && UNPAID.includes(r.status))) && `${r.i.number} ${r.i.title} ${r.i.billTo.name} ${clientName(r.i.billTo)}`.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => b.i.issueDate.localeCompare(a.i.issueDate) || b.i.number.localeCompare(a.i.number))
    .map((r) => r.i)
  const open = rows.filter((r) => UNPAID.includes(r.status))
  const sum = (list) => mask(formatSums(list, currency))
  const dueOf = (list) => list.map((r) => ({ currency: r.i.currency, amount: r.t.balance }))
  const overdue = open.filter((r) => r.status === 'overdue')

  if (loading || !user) return null
  const hasProfile = profile.name || profile.company

  return (
    <div className="space-y-5 pb-24">
      <PageHeader title="Invoices" subtitle="Bill clients and see who still owes you." icon={FileText}
        actions={<>
          <Button variant="secondary" onClick={() => setSheet('profile')}><Settings2 className="h-4 w-4" /> Your details</Button>
          <Button onClick={() => setSheet('new')}><Plus className="h-4 w-4" /> New invoice</Button>
        </>} />

      {!hasProfile && (
        <Card className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm" style={{ color: 'var(--text-1)' }}>Add your name and how to pay you. It’s printed on every invoice.</p>
          <Button size="sm" onClick={() => setSheet('profile')}>Add details</Button>
        </Card>
      )}

      {invoices.length === 0 ? (
        <EmptyState icon={FileText} title="No invoices yet" description="Create one here, or open a project and invoice it from there." action={<Button onClick={() => setSheet('new')}>New invoice</Button>} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            <StatTile label="Waiting to be paid" value={sum(dueOf(open))} hint={`${open.length} invoice${open.length === 1 ? '' : 's'}`} />
            <StatTile label="Overdue" value={sum(dueOf(overdue))} hint={overdue.length ? `${overdue.length} late` : 'None late'} tone={overdue.length ? 'negative' : 'neutral'} />
            <StatTile label={`Received in ${today.slice(0, 4)}`} tone="positive"
              value={sum(rows.flatMap((r) => r.i.payments.filter((p) => p.date.slice(0, 4) === today.slice(0, 4)).map((p) => ({ currency: r.i.currency, amount: p.amount }))))} />
          </div>
          <Card className="flex flex-col gap-3">
            <div className="flex gap-2">
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search client or number" aria-label="Search invoices" />
              <Select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter by status" style={{ width: 'auto' }}>
                <option value="all">All</option>
                <option value="unpaid">Unpaid</option>
                {Object.entries(INVOICE_STATUS).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
              </Select>
            </div>
            {visible.length ? <InvoiceList invoices={visible} /> : <p className="py-6 text-center text-sm" style={{ color: 'var(--text-2)' }}>No invoices match.</p>}
          </Card>
        </>
      )}

      {sheet === 'profile' && <ProfileFormSheet onClose={() => setSheet(null)} />}
      {sheet === 'new' && <InvoiceFormSheet onClose={() => setSheet(null)} onSaved={(i) => router.push(`/dashboard/invoices/${i.id}`)} />}
    </div>
  )
}
