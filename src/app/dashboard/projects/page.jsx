'use client'

import { Suspense, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { FolderKanban, Plus } from 'lucide-react'
import { useAuth } from '../../../context/AuthContext'
import { useDashboardToday } from '../../../context/DashboardTodayContext'
import { PROJECT_STATUS, clientName, useWork } from '../../../context/WorkContext'
import { todayKey } from '../../../lib/growthMath'
import { isOwner } from '../../../lib/owner'
import { formatInvoiceDate } from '../../../lib/invoice'
import { Badge, Button, EmptyState, PageHeader, ProgressBar, SegmentedControl } from '../../../components/ui'
import TeamProjectCard from '../../../modules/project/TeamProjectCards'
import TeamProjectForm from '../../../modules/project/TeamProjectForm'
import { useTeamProjects } from '../../../modules/project/TeamProjectsContext'
import { ProjectFormSheet } from '../../../components/work/WorkForms'

// useSearchParams needs a Suspense boundary on a statically rendered route.
export default function ProjectsPage() {
  return <Suspense fallback={null}><Projects /></Suspense>
}

function Projects() {
  const linkStatus = useSearchParams().get('status')
  const team = useTeamProjects()
  const router = useRouter()
  const { user, loading } = useAuth()
  const { projects, clients } = useWork()
  const { tasks } = useDashboardToday()
  const [filter, setFilter] = useState('active')
  const [creating, setCreating] = useState(false)
  const today = todayKey()
  useEffect(() => { if (linkStatus === 'all' || PROJECT_STATUS[linkStatus]) setFilter(linkStatus) }, [linkStatus])
  if (loading || !user) return null

  const visible = projects.filter((p) => filter === 'all' || p.status === filter)
    .sort((a, b) => (a.dueDate || '9').localeCompare(b.dueDate || '9'))

  // "Planned" exists only for team projects; it belongs with the active ones.
  const teamVisible = team.projects.filter((p) => filter === 'all' || p.status === filter || (filter === 'active' && p.status === 'planned'))
  const actions = (
    <>
      {team.enabled && (team.isSuper || isOwner(user)) && <Button variant="ghost" onClick={() => router.push('/dashboard/admin/users')}>Users</Button>}
      {team.enabled && <Button variant="secondary" onClick={() => setCreating('team')}><Plus className="h-4 w-4" /> Team project</Button>}
      <Button onClick={() => setCreating('own')}><Plus className="h-4 w-4" /> New project</Button>
    </>
  )

  return (
    <div className="space-y-5 pb-24">
      <PageHeader title="Projects" subtitle="Client work: tasks, deadlines and invoices." icon={FolderKanban} actions={actions} />
      {team.error && <p role="alert" className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>Team projects could not be loaded. Reload to try again.</p>}
      {projects.length === 0 && team.projects.length === 0 ? (
        <EmptyState icon={FolderKanban} title="No projects yet" description="Add a project, break it into tasks, then invoice the client from the same page." action={<Button onClick={() => setCreating('own')}>New project</Button>} />
      ) : (
        <>
          <SegmentedControl value={filter} onChange={setFilter} options={[...Object.entries(PROJECT_STATUS).map(([value, s]) => ({ value, label: s.label })), { value: 'all', label: 'All' }]} />
          {visible.length + teamVisible.length === 0 && <p className="py-8 text-center text-sm" style={{ color: 'var(--text-2)' }}>No projects here.</p>}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {teamVisible.map((p) => <TeamProjectCard key={p.id} project={p} />)}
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
      {team.trashed.length > 0 && (
        <details>
          <summary className="min-h-[44px] cursor-pointer py-2.5 text-sm font-bold" style={{ color: 'var(--text-2)' }}>Trash ({team.trashed.length})</summary>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{team.trashed.map((p) => <TeamProjectCard key={p.id} project={p} />)}</div>
        </details>
      )}
      {creating === 'team' && <TeamProjectForm onClose={() => setCreating(false)} onSaved={(id) => router.push(`/dashboard/projects/${id}?tab=people`)} />}
      {creating === 'own' && <ProjectFormSheet onClose={() => setCreating(false)} onSaved={(p) => router.push(`/dashboard/projects/${p.id}`)} />}
    </div>
  )
}
