'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { FolderKanban, Plus } from 'lucide-react'
import { useAuth } from '../../../context/AuthContext'
import { useDashboardToday } from '../../../context/DashboardTodayContext'
import { PROJECT_STATUS, clientName, useWork } from '../../../context/WorkContext'
import { todayKey } from '../../../lib/growthMath'
import { formatInvoiceDate } from '../../../lib/invoice'
import { Badge, Button, EmptyState, PageHeader, ProgressBar, SegmentedControl } from '../../../components/ui'
import { ProjectFormSheet } from '../../../components/work/WorkForms'

export default function ProjectsPage() {
  const router = useRouter()
  const { user, loading } = useAuth()
  const { projects, clients } = useWork()
  const { tasks } = useDashboardToday()
  const [filter, setFilter] = useState('active')
  const [creating, setCreating] = useState(false)
  const today = todayKey()
  if (loading || !user) return null

  const visible = projects.filter((p) => filter === 'all' || p.status === filter)
    .sort((a, b) => (a.dueDate || '9').localeCompare(b.dueDate || '9'))

  return (
    <div className="space-y-5 pb-24">
      <PageHeader title="Projects" subtitle="Client work: tasks, deadlines and invoices." icon={FolderKanban} actions={<Button onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> New project</Button>} />
      {projects.length === 0 ? (
        <EmptyState icon={FolderKanban} title="No projects yet" description="Add a project, break it into tasks, then invoice the client from the same page." action={<Button onClick={() => setCreating(true)}>New project</Button>} />
      ) : (
        <>
          <SegmentedControl value={filter} onChange={setFilter} options={[...Object.entries(PROJECT_STATUS).map(([value, s]) => ({ value, label: s.label })), { value: 'all', label: 'All' }]} />
          {visible.length === 0 && <p className="py-8 text-center text-sm" style={{ color: 'var(--text-2)' }}>No projects here.</p>}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {visible.map((p) => {
              const own = tasks.filter((t) => t.projectId === p.id)
              const done = own.filter((t) => t.completed).length
              const late = p.status !== 'done' && p.dueDate && p.dueDate < today
              return (
                <Link key={p.id} href={`/dashboard/projects/${p.id}`} className="glass-card !p-4 flex flex-col gap-3">
                  <span className="flex items-start justify-between gap-2">
                    <span className="min-w-0">
                      <span className="block truncate text-base font-extrabold" style={{ color: 'var(--text-1)' }}>{p.name}</span>
                      <span className="block truncate text-sm" style={{ color: 'var(--text-2)' }}>{clientName(clients.find((c) => c.id === p.clientId)) || 'No client'}</span>
                    </span>
                    <Badge color={PROJECT_STATUS[p.status].color}>{PROJECT_STATUS[p.status].label}</Badge>
                  </span>
                  <ProgressBar value={own.length ? (done / own.length) * 100 : p.status === 'done' ? 100 : 0} height={6} />
                  <span className="flex justify-between gap-2 text-xs font-semibold" style={{ color: 'var(--text-2)' }}>
                    <span>{own.length ? `${done} of ${own.length} tasks done` : 'No tasks yet'}</span>
                    {p.dueDate && <span style={{ color: late ? 'var(--danger)' : undefined }}>{late ? 'Late · ' : 'Due '}{formatInvoiceDate(p.dueDate)}</span>}
                  </span>
                </Link>
              )
            })}
          </div>
        </>
      )}
      {creating && <ProjectFormSheet onClose={() => setCreating(false)} onSaved={(p) => router.push(`/dashboard/projects/${p.id}`)} />}
    </div>
  )
}
