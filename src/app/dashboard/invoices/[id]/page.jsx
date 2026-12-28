'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { ArrowLeft, Ban, FileText, FolderKanban, Pencil, RotateCcw, Send, Trash2, Wallet, X } from 'lucide-react'
import { useAuth } from '../../../../context/AuthContext'
import { useFinance } from '../../../../context/FinanceContext'
import { useToast } from '../../../../context/ToastContext'
import { useWork } from '../../../../context/WorkContext'
import { todayKey } from '../../../../lib/growthMath'
import { INVOICE_STATUS, formatInvoiceDate, invoiceMoney, invoiceStatus, invoiceTotals } from '../../../../lib/invoice'
import { Badge, Button, Card, EmptyState } from '../../../../components/ui'
import InvoiceDocument from '../../../../components/work/InvoiceDocument'
import PrintButton from '../../../../components/work/PrintButton'
import { SendSheet, useInvoiceShare } from '../../../../components/work/SendInvoice'
import { useMoneyProjects } from '../../../../modules/money/useMoneyProjects'
import { InvoiceFormSheet, PaymentSheet, ProfileFormSheet } from '../../../../components/work/WorkForms'

/** A copy outside the app shell, whose scroll areas would cut a long invoice off at one page. */
function PrintCopy({ children }) {
  const [mounted, setMounted] = useState(false)
  useEffect(() => { setMounted(true) }, [])
  return mounted ? createPortal(<div className="print-root" aria-hidden>{children}</div>, document.body) : null
}

export default function InvoicePage() {
  const { id } = useParams()
  const router = useRouter()
  const { user, loading } = useAuth()
  const { invoices, profile, hydrated, setInvoiceStatus, removePayment, deleteInvoice } = useWork()
  const { transactions, deleteTransaction } = useFinance()
  const projects = useMoneyProjects()
  const { show } = useToast()
  const [sheet, setSheet] = useState(null)
  const invoice = invoices.find((i) => i.id === id)
  const share = useInvoiceShare(invoice)

  if (loading || !user || !hydrated) return null
  if (!invoice) {
    return <EmptyState icon={FileText} title="Invoice not found" description="It may have been deleted." action={<Link href="/dashboard/invoices"><Button>All invoices</Button></Link>} />
  }

  const today = todayKey()
  const status = invoiceStatus(invoice, today)
  const t = invoiceTotals(invoice)
  const project = projects.find((p) => p.id === invoice.projectId)
  const cancelled = status === 'cancelled'
  const doc = <InvoiceDocument invoice={invoice} from={profile} today={today} />

  const dropPayment = (p) => {
    const inLedger = p.txId && transactions.some((x) => x.id === p.txId)
    if (!window.confirm(`Remove this payment of ${invoiceMoney(p.amount, invoice.currency)}?${inLedger ? ' Its income entry in your ledger goes too.' : ''}`)) return
    if (inLedger) deleteTransaction(p.txId)
    removePayment(invoice.id, p.id)
  }
  const remove = async () => {
    if (t.paid > 0) { show('Remove its payments first, or cancel the invoice.'); return }
    if (!window.confirm(`Delete invoice ${invoice.number}? This can’t be undone.${invoice.shareToken ? ' The client’s link stops working too.' : ''}`)) return
    if (invoice.shareToken && !(await share.revoke())) { show('Couldn’t turn off the client’s link, so nothing was deleted.'); return }
    const res = deleteInvoice(invoice.id)
    if (res.ok) router.replace('/dashboard/invoices')
    else show(res.error)
  }

  return (
    <div className="space-y-5 pb-24">
      <Link href="/dashboard/invoices" className="inline-flex items-center gap-1 text-sm font-semibold hover:underline" style={{ color: 'var(--text-2)' }}><ArrowLeft className="h-4 w-4" /> Invoices</Link>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex flex-wrap items-center gap-2 text-2xl font-extrabold tracking-tight" style={{ color: 'var(--text-1)' }}>
            {invoice.number} <Badge color={INVOICE_STATUS[status].color}>{INVOICE_STATUS[status].label}</Badge>
          </h1>
          {project && <Link href={`/dashboard/projects/${project.id}${project.team ? '?tab=money' : ''}`} className="mt-1 inline-flex items-center gap-1 text-sm font-semibold hover:underline" style={{ color: 'var(--accent)' }}><FolderKanban className="h-3.5 w-3.5" /> {project.name}</Link>}
        </div>
        <div className="flex flex-wrap gap-2">
          {!cancelled && <Button onClick={() => setSheet(profile.name || profile.company ? 'send' : 'profile')}><Send className="h-4 w-4" /> Send</Button>}
          {!cancelled && t.balance > 0 && <Button variant="secondary" onClick={() => setSheet('pay')}><Wallet className="h-4 w-4" /> Record payment</Button>}
          <PrintButton name={invoice.number} variant="secondary" />
        </div>
      </div>

      {share.stale && share.error && (
        <Card className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm" style={{ color: 'var(--danger)' }}>The client’s link still shows the old version. {share.error}</p>
          <Button size="sm" onClick={share.publish} disabled={share.busy}>Update link</Button>
        </Card>
      )}

      {doc}
      <PrintCopy>{doc}</PrintCopy>

      {invoice.payments.length > 0 && (
        <Card className="flex flex-col gap-2">
          <h2 className="text-base font-extrabold" style={{ color: 'var(--text-1)' }}>Payments</h2>
          {invoice.payments.map((p) => (
            <div key={p.id} className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm" style={{ background: 'var(--input-bg)', color: 'var(--text-1)' }}>
              <strong className="tabular-nums">{invoiceMoney(p.amount, invoice.currency)}</strong>
              <span className="min-w-0 flex-1 truncate" style={{ color: 'var(--text-2)' }}>{formatInvoiceDate(p.date)}{p.note ? ` · ${p.note}` : ''}{p.txId ? ' · in ledger' : ''}</span>
              <Button size="sm" variant="ghost" onClick={() => dropPayment(p)} aria-label="Remove payment"><X className="h-4 w-4" /></Button>
            </div>
          ))}
        </Card>
      )}

      <div className="flex flex-wrap gap-2">
        {!cancelled && <Button variant="secondary" onClick={() => setSheet('edit')}><Pencil className="h-4 w-4" /> Edit</Button>}
        {status === 'draft' && <Button variant="secondary" onClick={() => setInvoiceStatus(invoice.id, 'sent')}>Mark as sent</Button>}
        {cancelled
          ? <Button variant="secondary" onClick={() => setInvoiceStatus(invoice.id, invoice.sentAt ? 'sent' : 'draft')}><RotateCcw className="h-4 w-4" /> Restore</Button>
          : t.balance > 0 && <Button variant="secondary" onClick={() => { if (window.confirm(`Cancel ${invoice.number}? It stays on record but is no longer owed.`)) setInvoiceStatus(invoice.id, 'cancelled') }}><Ban className="h-4 w-4" /> Cancel invoice</Button>}
        <Button variant="danger" onClick={remove}><Trash2 className="h-4 w-4" /> Delete</Button>
      </div>

      {sheet === 'send' && <SendSheet invoice={invoice} share={share} onClose={() => setSheet(null)} />}
      {sheet === 'profile' && <ProfileFormSheet onClose={() => setSheet(null)} onSaved={() => setSheet('send')} />}
      {sheet === 'pay' && <PaymentSheet invoice={invoice} onClose={() => setSheet(null)} />}
      {sheet === 'edit' && <InvoiceFormSheet invoice={invoice} onClose={() => setSheet(null)} />}
    </div>
  )
}
