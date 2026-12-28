'use client'

import { useState } from 'react'
import { ChevronRight, Plus, Users } from 'lucide-react'
import { useAuth } from '../../../context/AuthContext'
import { useFinance } from '../../../context/FinanceContext'
import { usePrivacy } from '../../../context/PrivacyContext'
import { clientName, useWork } from '../../../context/WorkContext'
import { todayKey } from '../../../lib/growthMath'
import { formatSums, invoiceStatus, invoiceTotals } from '../../../lib/invoice'
import { Button, Card, EmptyState, PageHeader } from '../../../components/ui'
import { useMoneyProjects } from '../../../modules/money/useMoneyProjects'
import { ClientFormSheet } from '../../../components/work/WorkForms'

export default function ClientsPage() {
  const { user, loading } = useAuth()
  const { currency } = useFinance()
  const { mask } = usePrivacy()
  const { clients, invoices } = useWork()
  const projects = useMoneyProjects()
  const [editing, setEditing] = useState(null)
  const today = todayKey()
  if (loading || !user) return null

  return (
    <div className="space-y-5 pb-24">
      <PageHeader title="Clients" subtitle="Who you work for, and what they owe you." icon={Users} actions={<Button onClick={() => setEditing('new')}><Plus className="h-4 w-4" /> New client</Button>} />
      {clients.length === 0 ? (
        <EmptyState icon={Users} title="No clients yet" description="Add a client once. Their details fill in on every project and invoice." action={<Button onClick={() => setEditing('new')}>Add a client</Button>} />
      ) : (
        <Card className="flex flex-col gap-2">
          {[...clients].sort((a, b) => clientName(a).localeCompare(clientName(b))).map((c) => {
            const count = projects.filter((p) => p.clientId === c.id).length
            const due = invoices.filter((i) => i.clientId === c.id && ['sent', 'partial', 'overdue'].includes(invoiceStatus(i, today)))
              .map((i) => ({ currency: i.currency, amount: invoiceTotals(i).balance }))
            return (
              <button key={c.id} type="button" onClick={() => setEditing(c)} className="flex items-center gap-3 rounded-xl px-3 py-3 text-left hover:opacity-90" style={{ background: 'var(--input-bg)' }}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold" style={{ color: 'var(--text-1)' }}>{clientName(c)}</span>
                  <span className="block truncate text-xs" style={{ color: 'var(--text-2)' }}>{[c.company && c.name, c.email, c.phone].filter(Boolean).join(' · ') || 'No contact details'}</span>
                </span>
                <span className="shrink-0 text-right text-xs" style={{ color: 'var(--text-2)' }}>
                  {due.length > 0 && <span className="block text-sm font-extrabold tabular-nums" style={{ color: 'var(--text-1)' }}>Owes {mask(formatSums(due, currency))}</span>}
                  {count} project{count === 1 ? '' : 's'}
                </span>
                <ChevronRight className="h-4 w-4 shrink-0" style={{ color: 'var(--text-3)' }} />
              </button>
            )
          })}
        </Card>
      )}
      {editing && <ClientFormSheet client={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </div>
  )
}
