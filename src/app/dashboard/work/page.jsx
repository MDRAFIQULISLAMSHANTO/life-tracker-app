'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { FolderKanban, Plus } from 'lucide-react'
import { useAuth } from '../../../context/AuthContext'
import { useFinance } from '../../../context/FinanceContext'
import { usePrivacy } from '../../../context/PrivacyContext'
import { useWorkSummary } from '../../../hooks/useWorkSummary'
import { formatInvoiceDate, formatSums, sumByCurrency } from '../../../lib/invoice'
import { dueMeta, sortTasks } from '../../../components/dashboard/TaskBits'
import Attention from '../../../components/dashboard/Attention'
import LinkStat from '../../../components/dashboard/LinkStat'
import InvoiceList from '../../../components/work/InvoiceList'
import TeamProjectCard from '../../../modules/project/TeamProjectCards'
import { useTeamProjects } from '../../../modules/project/TeamProjectsContext'
import { InvoiceFormSheet, ProjectFormSheet } from '../../../components/work/WorkForms'
import { Button, Card, EmptyState, PageHeader, ProgressBar } from '../../../components/ui'

const row = 'flex min-h-[48px] items-center gap-3 rounded-xl px-3 py-2.5 hover:opacity-90'
const rowStyle = { background: 'var(--input-bg)' }

function Panel({ id, title, link, children }) {
  return (
    <Card as="section" id={id} className="flex min-w-0 scroll-mt-4 flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-extrabold" style={{ color: 'var(--text-1)' }}>{title}</h2>
        {link && <Link href={link[1]} className="inline-flex min-h-[40px] items-center text-sm font-bold" style={{ color: 'var(--accent)' }}>{link[0]}</Link>}
      </div>
      {children}
    </Card>
  )
}
const Nothing = ({ children }) => <p className="text-sm" style={{ color: 'var(--text-2)' }}>{children}</p>

/** Received against invoiced, one bar per currency: currencies are never added together. */
function MoneyBars({ invoiced, received, mask }) {
  const paid = new Map(sumByCurrency(received).map((r) => [r.currency, r.amount]))
  return sumByCurrency(invoiced).map(({ currency, amount }) => {
    const got = paid.get(currency) || 0
    return (
      <Link key={currency} href="/dashboard/invoices" className="block rounded-xl p-3 hover:opacity-90" style={rowStyle}>
        <span className="mb-2 flex flex-wrap justify-between gap-x-3 text-sm font-bold tabular-nums" style={{ color: 'var(--text-1)' }}>
          <span>{mask(formatSums([{ currency, amount: got }], currency))} received</span>
          <span style={{ color: 'var(--text-2)' }}>of {mask(formatSums([{ currency, amount }], currency))}</span>
        </span>
        <ProgressBar value={amount ? (got / amount) * 100 : 0} color="var(--success)" />
      </Link>
    )
  })
}

export default function ProjectDashboard() {
  const router = useRouter()
  const { user, loading } = useAuth()
  const { currency } = useFinance()
  const { mask } = usePrivacy()
  const w = useWorkSummary()
  const team = useTeamProjects()
  const teamOpen = team.projects.filter((p) => p.status !== 'done')
  const [sheet, setSheet] = useState(null)
  if (loading || !user) return null

  const nextTasks = sortTasks(w.openTasks).slice(0, 8)
  const unpaid = [...w.openInvoices].sort((a, b) => (a.invoice.dueDate || '9').localeCompare(b.invoice.dueDate || '9')).slice(0, 5).map((r) => r.invoice)
  const actions = (
    <>
      <Button variant="secondary" onClick={() => setSheet('invoice')}><Plus className="h-4 w-4" /> Invoice</Button>
      <Button onClick={() => setSheet('project')}><Plus className="h-4 w-4" /> Project</Button>
    </>
  )

  return (
    <div className="space-y-5 pb-24">
      <PageHeader title="Project dashboard" subtitle="Projects, tasks and client payments." icon={FolderKanban} actions={actions} />
      <Attention items={w.attention} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <LinkStat href="/dashboard/projects?status=active" label="Active projects" value={w.active.length + team.projects.filter((p) => p.status === 'active').length} hint={`${w.projects.length + team.projects.length} in total`} />
        <LinkStat href="#tasks" label="Open tasks" value={w.openTasks.length} hint={w.lateTasks.length ? `${w.lateTasks.length} late` : 'None late'} tone={w.lateTasks.length ? 'var(--danger)' : undefined} />
        <LinkStat href="/dashboard/invoices?status=unpaid" label="Clients owe you" value={mask(formatSums(w.due, currency))} hint={`${w.openInvoices.length} unpaid`} />
        <LinkStat href="/dashboard/invoices?status=overdue" label="Overdue" value={mask(formatSums(w.overdueDue, currency))} hint={w.overdue.length ? `${w.overdue.length} late` : 'None late'} tone={w.overdue.length ? 'var(--danger)' : undefined} />
      </div>

      {w.projects.length + team.projects.length === 0 && (
        <EmptyState icon={FolderKanban} title="No projects yet" description="Add a project, break it into tasks, then invoice the client from the same page." action={<Button onClick={() => setSheet('project')}>New project</Button>} />
      )}

      {teamOpen.length > 0 && (
        <Panel title="Team projects" link={['All projects', '/dashboard/projects']}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{teamOpen.slice(0, 6).map((p) => <TeamProjectCard key={p.id} project={p} />)}</div>
        </Panel>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Active projects" link={['All projects', '/dashboard/projects']}>
          {w.active.length === 0 && <Nothing>No active projects.</Nothing>}
          {w.active.slice(0, 6).map((p) => (
            <Link key={p.id} href={`/dashboard/projects/${p.id}`} className="block rounded-xl p-3 hover:opacity-90" style={rowStyle}>
              <span className="mb-2 flex justify-between gap-3 text-sm">
                <span className="min-w-0 truncate font-bold" style={{ color: 'var(--text-1)' }}>{p.name}</span>
                <span className="shrink-0 text-xs font-semibold" style={{ color: p.late ? 'var(--danger)' : 'var(--text-2)' }}>
                  {p.dueDate ? `${p.late ? 'Late · ' : 'Due '}${formatInvoiceDate(p.dueDate)}` : 'No deadline'}
                </span>
              </span>
              <ProgressBar value={p.pct} height={6} />
              <span className="mt-1.5 block text-xs" style={{ color: 'var(--text-2)' }}>{p.taskCount ? `${p.done} of ${p.taskCount} tasks done` : 'No tasks yet'}</span>
            </Link>
          ))}
        </Panel>

        <Panel id="tasks" title="Next tasks" link={['All tasks', '/dashboard/tasks']}>
          {nextTasks.length === 0 && <Nothing>No open project tasks.</Nothing>}
          {nextTasks.map((t) => {
            const due = dueMeta(t)
            return (
              <Link key={t.id} href={`/dashboard/projects/${t.projectId}`} className={row} style={rowStyle}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold" style={{ color: 'var(--text-1)' }}>{t.title}</span>
                  <span className="block truncate text-xs" style={{ color: 'var(--text-2)' }}>{t.project.name}</span>
                </span>
                <span className="shrink-0 text-xs font-semibold" style={{ color: due.tone === 'overdue' ? 'var(--danger)' : 'var(--text-2)' }}>{due.label}</span>
              </Link>
            )
          })}
        </Panel>

        <Panel title="Unpaid invoices" link={['All invoices', '/dashboard/invoices']}>
          {unpaid.length ? <InvoiceList invoices={unpaid} /> : <Nothing>Nothing waiting to be paid.</Nothing>}
        </Panel>

        <Panel title="Client money" link={['Clients', '/dashboard/clients']}>
          {w.invoiced.length ? <MoneyBars invoiced={w.invoiced} received={w.received} mask={mask} /> : <Nothing>Send an invoice to see what has been paid.</Nothing>}
          {w.debtors.map((d) => (
            <Link key={d.client.id} href={`/dashboard/invoices?status=unpaid&q=${encodeURIComponent(d.name)}`} className={row} style={rowStyle}>
              <span className="min-w-0 flex-1 truncate text-sm font-bold" style={{ color: 'var(--text-1)' }}>{d.name}</span>
              <span className="shrink-0 text-sm font-bold tabular-nums" style={{ color: 'var(--text-1)' }}>owes {mask(formatSums(d.due, currency))}</span>
            </Link>
          ))}
        </Panel>
      </div>

      {sheet === 'project' && <ProjectFormSheet onClose={() => setSheet(null)} onSaved={(p) => router.push(`/dashboard/projects/${p.id}`)} />}
      {sheet === 'invoice' && <InvoiceFormSheet onClose={() => setSheet(null)} onSaved={(i) => router.push(`/dashboard/invoices/${i.id}`)} />}
    </div>
  )
}
