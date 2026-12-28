'use client'

import { Suspense, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { ArrowLeft, ArrowRight, Check, FolderKanban, Pencil, Plus, Trash2 } from 'lucide-react'
import { useAuth } from '../../../../context/AuthContext'
import { useDashboardToday } from '../../../../context/DashboardTodayContext'
import { usePrivacy } from '../../../../context/PrivacyContext'
import { useToast } from '../../../../context/ToastContext'
import { PROJECT_STATUS, clientName, useWork } from '../../../../context/WorkContext'
import { formatInvoiceDate, formatSums, invoiceMoney, invoiceTotals } from '../../../../lib/invoice'
import { TaskFormSheet, dueMeta, sortTasks } from '../../../../components/dashboard/TaskBits'
import { Badge, Button, Card, EmptyState, Input, StatTile } from '../../../../components/ui'
import InvoiceList from '../../../../components/work/InvoiceList'
import { TEAM_ID } from '../../../../modules/project/fields'
import ProjectCash from '../../../../modules/money/ProjectCash'
import TeamProjectPage from '../../../../modules/project/TeamProjectPage'
import { InvoiceFormSheet, ProjectFormSheet } from '../../../../components/work/WorkForms'

const COLUMNS = [
  { key: 'todo', label: 'To do' },
  { key: 'doing', label: 'In progress' },
  { key: 'done', label: 'Done' },
]
const columnOf = (t) => (t.completed ? 'done' : t.stage === 'doing' ? 'doing' : 'todo')

function TaskBoard({ projectId, tasks }) {
  const { addTask, updateTask } = useDashboardToday()
  const [title, setTitle] = useState('')
  const [editing, setEditing] = useState(null)
  const move = (t, to) => updateTask(t.id, { completed: to === 'done', stage: to === 'doing' ? 'doing' : 'todo' })
  const add = (e) => {
    e.preventDefault()
    if (addTask({ title, projectId }).ok) setTitle('')
  }
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-extrabold" style={{ color: 'var(--text-1)' }}>Tasks</h2>
        <Button size="sm" variant="secondary" onClick={() => setEditing('new')}>Add with details</Button>
      </div>
      <form onSubmit={add} className="flex gap-2">
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add a task" aria-label="New task" />
        <Button type="submit" disabled={!title.trim()}><Plus className="h-4 w-4" /> Add</Button>
      </form>
      <div className="grid gap-3 lg:grid-cols-3">
        {COLUMNS.map((c, ci) => {
          const items = sortTasks(tasks.filter((t) => columnOf(t) === c.key))
          return (
            <div key={c.key} className="flex flex-col gap-2 rounded-2xl p-3" style={{ background: 'var(--input-bg)' }}>
              <h3 className="flex justify-between px-1 text-sm font-bold" style={{ color: 'var(--text-1)' }}>{c.label} <span style={{ color: 'var(--text-2)' }}>{items.length}</span></h3>
              {items.length === 0 && <p className="px-1 py-2 text-sm" style={{ color: 'var(--text-2)' }}>Nothing here</p>}
              {items.map((t) => {
                const due = dueMeta(t)
                return (
                  <div key={t.id} className="flex items-center gap-1 rounded-xl p-1.5 pl-3" style={{ background: 'var(--card-bg)', border: '1px solid var(--card-border)' }}>
                    <button type="button" onClick={() => setEditing(t)} className="min-w-0 flex-1 py-1 text-left">
                      <span className="block break-words text-sm font-semibold" style={{ color: 'var(--text-1)' }}>{t.title}</span>
                      {!t.completed && <span className="text-xs" style={{ color: due.tone === 'overdue' ? 'var(--danger)' : 'var(--text-2)' }}>{due.label}{t.priority === 'high' ? ' · High priority' : ''}</span>}
                    </button>
                    {ci > 0 && <Button size="sm" variant="ghost" style={{ padding: '0 0.5rem' }} onClick={() => move(t, COLUMNS[ci - 1].key)} aria-label={`Move ${t.title} back to ${COLUMNS[ci - 1].label}`}><ArrowLeft className="h-4 w-4" /></Button>}
                    {ci < 2 && <Button size="sm" variant="ghost" style={{ padding: '0 0.5rem' }} onClick={() => move(t, COLUMNS[ci + 1].key)} aria-label={`Move ${t.title} to ${COLUMNS[ci + 1].label}`}>{ci === 1 ? <Check className="h-4 w-4" /> : <ArrowRight className="h-4 w-4" />}</Button>}
                  </div>
                )
              })}
            </div>
          )
        })}
      </div>
      <TaskFormSheet open={!!editing} task={editing === 'new' ? null : editing} defaultProjectId={projectId} onClose={() => setEditing(null)} />
    </section>
  )
}

export default function ProjectPage() {
  const { id } = useParams()
  const { user, loading } = useAuth()
  if (!TEAM_ID.test(id)) return <OwnProject id={id} />
  if (loading || !user) return null
  return <Suspense fallback={null}><TeamProjectPage key={id} id={id} /></Suspense>
}

function OwnProject({ id }) {
  const router = useRouter()
  const { user, loading } = useAuth()
  const { projects, clients, invoices, hydrated, saveProject, deleteProject } = useWork()
  const { tasks, updateTask } = useDashboardToday()
  const { mask } = usePrivacy()
  const { show } = useToast()
  const [sheet, setSheet] = useState(null)
  const project = projects.find((p) => p.id === id)

  if (loading || !user || !hydrated) return null
  if (!project) {
    return <EmptyState icon={FolderKanban} title="Project not found" description="It may have been deleted." action={<Link href="/dashboard/projects"><Button>All projects</Button></Link>} />
  }

  const client = clients.find((c) => c.id === project.clientId)
  const ownTasks = tasks.filter((t) => t.projectId === id)
  const own = invoices.filter((i) => i.projectId === id).sort((a, b) => b.issueDate.localeCompare(a.issueDate))
  const live = own.filter((i) => i.status !== 'cancelled').map((i) => ({ currency: i.currency, ...invoiceTotals(i) }))
  const sum = (key) => mask(formatSums(live.map((i) => ({ currency: i.currency, amount: i[key] })), project.currency))

  const remove = () => {
    if (!window.confirm(`Delete "${project.name}"? Its tasks stay in Tasks.`)) return
    const res = deleteProject(id)
    if (!res.ok) { show(res.error); return }
    ownTasks.forEach((t) => updateTask(t.id, { projectId: null }))
    router.replace('/dashboard/projects')
  }

  return (
    <div className="space-y-6 pb-24">
      <Link href="/dashboard/projects" className="inline-flex items-center gap-1 text-sm font-semibold hover:underline" style={{ color: 'var(--text-2)' }}><ArrowLeft className="h-4 w-4" /> Projects</Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="break-words text-2xl font-extrabold tracking-tight" style={{ color: 'var(--text-1)' }}>{project.name}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm" style={{ color: 'var(--text-2)' }}>
            <Badge color={PROJECT_STATUS[project.status].color}>{PROJECT_STATUS[project.status].label}</Badge>
            {clientName(client) || 'No client'}{project.dueDate && ` · due ${formatInvoiceDate(project.dueDate)}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setSheet('edit')}><Pencil className="h-4 w-4" /> Edit</Button>
          {project.status !== 'done' && <Button variant="secondary" onClick={() => saveProject({ ...project, status: 'done' })}><Check className="h-4 w-4" /> Complete</Button>}
          <Button variant="ghost" onClick={remove} aria-label="Delete project"><Trash2 className="h-4 w-4" /></Button>
        </div>
      </div>

      {project.description && <p className="max-w-prose whitespace-pre-line text-sm" style={{ color: 'var(--text-2)' }}>{project.description}</p>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Agreed price" value={project.price ? mask(invoiceMoney(project.price, project.currency)) : 'Not set'} />
        <StatTile label="Invoiced" value={sum('total')} />
        <StatTile label="Received" value={sum('paid')} tone="positive" />
        <StatTile label="Still due" value={sum('balance')} />
      </div>

      <TaskBoard projectId={id} tasks={ownTasks} />

      <Card className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold" style={{ color: 'var(--text-1)' }}>Invoices</h2>
          <Button size="sm" onClick={() => setSheet('invoice')}><Plus className="h-4 w-4" /> New invoice</Button>
        </div>
        {own.length ? <InvoiceList invoices={own} /> : <p className="text-sm" style={{ color: 'var(--text-2)' }}>No invoices yet. A new one starts with this project’s client and whatever part of the price you haven’t billed.</p>}
      </Card>

      <ProjectCash projectId={id} />

      {sheet === 'edit' && <ProjectFormSheet project={project} onClose={() => setSheet(null)} />}
      {sheet === 'invoice' && <InvoiceFormSheet project={project} onClose={() => setSheet(null)} onSaved={(i) => router.push(`/dashboard/invoices/${i.id}`)} />}
    </div>
  )
}
