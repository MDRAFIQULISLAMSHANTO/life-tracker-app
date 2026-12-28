'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowLeft, FolderKanban, Pencil, Trash2 } from 'lucide-react'
import { useToast } from '../../context/ToastContext'
import { todayKey } from '../../lib/growthMath'
import { formatInvoiceDate } from '../../lib/invoice'
import { Badge, Button, Card, CardSkeleton, EmptyState, ProgressBar, SegmentedControl } from '../../components/ui'
import LinkStat from '../../components/dashboard/LinkStat'
import FilesTab from '../files/FilesTab'
import MoneyTab from '../money/MoneyTab'
import HistoryTab from '../history/HistoryTab'
import PeopleTab from '../people/PeopleTab'
import { ROLES, can } from '../people/permissions'
import QuestionsTab from '../questions/QuestionsTab'
import TasksTab from '../tasks/TasksTab'
import { projectHealth, projectProgress } from '../tasks/model'
import { teamApi } from './client'
import { PROJECT_PRIORITY, TEAM_STATUS, TRASH_DAYS, eraseDate } from './fields'
import TeamProjectForm from './TeamProjectForm'
import { useTeamProject } from './useTeamProject'

export default function TeamProjectPage({ id }) {
  const { uid, me, isSuper, seesPeople, members, project, people, nameOf, loading, failed } = useTeamProject(id)
  const router = useRouter()
  const { show } = useToast()
  const [editing, setEditing] = useState(false)
  const base = `/dashboard/projects/${id}`
  const wanted = useSearchParams().get('tab')

  if (loading) return <CardSkeleton />
  if (!project) {
    return <EmptyState icon={FolderKanban} title={failed ? 'Could not load this project' : 'You can’t open this project'} description={failed ? 'Check your connection and try again.' : 'It was deleted, or you are not in it. Ask its owner for an invite.'} action={<Link href="/dashboard/projects"><Button>All projects</Button></Link>} />
  }

  const asOwner = isSuper || me?.role === 'owner'
  const tabs = [{ value: 'overview', label: 'Overview' }, ...(isSuper || can(me, 'tasks') ? [{ value: 'tasks', label: 'Tasks' }] : []), ...(isSuper || can(me, 'questions') ? [{ value: 'questions', label: `Questions${project.openQuestions ? ` ${project.openQuestions}` : ''}` }] : []), ...(isSuper || can(me, 'files') ? [{ value: 'files', label: 'Files' }] : []), ...(isSuper || can(me, 'payouts') ? [{ value: 'money', label: 'Money' }] : []), ...(seesPeople ? [{ value: 'people', label: 'People' }] : []), ...(isSuper || can(me, 'history') ? [{ value: 'history', label: 'History' }] : [])]
  const tab = tabs.some((t) => t.value === wanted) ? wanted : 'overview'
  const status = TEAM_STATUS[project.status]
  const late = project.status !== 'done' && project.dueDate && project.dueDate < todayKey()
  const stats = project.taskStats
  const health = projectHealth(project, todayKey())
  const owner = people.find((m) => m.role === 'owner')

  const setTrash = async (restore) => {
    if (!restore && !window.confirm(`Delete “${project.name}”? It moves to the trash and nobody else can open it. You can restore it for ${TRASH_DAYS} days. After that it is erased for good.`)) return
    try {
      await teamApi(restore ? 'PATCH' : 'DELETE', `/projects/${id}`, { version: project.version, ...(restore ? { restore: true } : {}) })
      show(restore ? 'Project restored' : 'Project moved to the trash')
      if (!restore) router.replace('/dashboard/projects')
    } catch (e) { show(e.message) }
  }

  return (
    <div className="space-y-5 pb-24">
      <Link href="/dashboard/projects" className="inline-flex min-h-[40px] items-center gap-1 text-sm font-semibold hover:underline" style={{ color: 'var(--text-2)' }}><ArrowLeft className="h-4 w-4" /> Projects</Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="break-words text-2xl font-extrabold tracking-tight" style={{ color: 'var(--text-1)' }}>{project.name}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm" style={{ color: 'var(--text-2)' }}>
            <Badge color={status.color}>{status.label}</Badge>{project.stage && <Badge color="var(--accent)">{project.stage}</Badge>}{project.priority === 'high' && <Badge color={PROJECT_PRIORITY.high.color}>High priority</Badge>}
            {me?.status === 'active' ? `You are ${ROLES[me.role].label.toLowerCase()}` : 'You are here as superuser'}
          </p>
        </div>
        {project.trashed ? asOwner && <Button onClick={() => setTrash(true)}>Restore project</Button> : (
          <div className="flex flex-wrap gap-2">
            {(isSuper || can(me, 'project', 'edit')) && <Button variant="secondary" onClick={() => setEditing(true)}><Pencil className="h-4 w-4" /> Edit</Button>}
            {asOwner && <Button variant="ghost" onClick={() => setTrash(false)} aria-label="Delete project"><Trash2 className="h-4 w-4" /></Button>}
          </div>
        )}
      </div>
      {project.trashed && <p className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>This project is in the trash. Only you can see it. It is erased for good after {formatInvoiceDate(eraseDate(project.deletedAt))}.</p>}

      {tabs.length > 1 && <div className="-mx-1 overflow-x-auto px-1"><SegmentedControl value={tab} onChange={(t) => router.replace(t === 'overview' ? base : `${base}?tab=${t}`, { scroll: false })} options={tabs} /></div>}

      {tab === 'overview' && (
        <>
          {stats?.n > 0 && (
            <Card className="flex flex-col gap-2">
              <span className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-2xl font-extrabold tabular-nums" style={{ color: 'var(--text-1)' }}>{projectProgress(stats)}% done</span>
                {health && <span className="text-sm" style={{ color: 'var(--text-2)' }}><strong style={{ color: health.color }}>{health.label}.</strong> {health.why}</span>}
              </span>
              <ProgressBar value={projectProgress(stats)} />
              <p className="text-sm" style={{ color: 'var(--text-2)' }}>{stats.done || 0} of {stats.n} tasks finished{stats.blocked ? `, ${stats.blocked} blocked` : ''}</p>
            </Card>
          )}
          {project.update && (
            <Card className="flex flex-col gap-1">
              <h2 className="text-sm font-extrabold" style={{ color: 'var(--text-1)' }}>Latest update{project.updateAt && <span className="font-semibold" style={{ color: 'var(--text-2)' }}> · {formatInvoiceDate(project.updateAt.slice(0, 10))}</span>}</h2>
              <p className="max-w-prose whitespace-pre-line break-words text-sm" style={{ color: 'var(--text-1)' }}>{project.update}</p>
            </Card>
          )}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {(isSuper || can(me, 'questions')) && <LinkStat href={`${base}?tab=questions`} label="Open questions" value={project.openQuestions || 0} />}
            {seesPeople && <LinkStat href={`${base}?tab=people`} label="People" value={people.length} hint={owner ? `Owner: ${owner.name}` : undefined} />}
            <Card style={{ padding: '1rem' }}>
              <span className="block text-xs font-bold" style={{ color: 'var(--text-2)' }}>Deadline</span>
              <span className="mt-1 block text-base font-extrabold sm:text-lg" style={{ color: late ? 'var(--danger)' : 'var(--text-1)' }}>{project.dueDate ? formatInvoiceDate(project.dueDate) : 'Not set'}</span>
              {project.startDate && <span className="mt-0.5 block text-xs" style={{ color: 'var(--text-2)' }}>Started {formatInvoiceDate(project.startDate)}</span>}
            </Card>
          </div>
          <Card className="flex flex-col gap-2">
            <h2 className="text-lg font-extrabold" style={{ color: 'var(--text-1)' }}>About</h2>
            <p className="max-w-prose whitespace-pre-line break-words text-sm" style={{ color: 'var(--text-2)' }}>{project.description || 'No description yet.'}</p>
          </Card>
        </>
      )}
      {tab === 'tasks' && <TasksTab project={project} me={me} isSuper={isSuper} uid={uid} people={people} nameOf={nameOf} />}
      {tab === 'questions' && <QuestionsTab project={project} me={me} isSuper={isSuper} uid={uid} people={people} nameOf={nameOf} />}
      {tab === 'files' && <FilesTab project={project} me={me} isSuper={isSuper} uid={uid} nameOf={nameOf} />}
      {tab === 'money' && <MoneyTab project={project} me={me} isSuper={isSuper} uid={uid} people={people} members={members} nameOf={nameOf} />}
      {tab === 'people' && <PeopleTab project={project} me={me} isSuper={isSuper} members={members} uid={uid} />}
      {tab === 'history' && <HistoryTab project={project} me={me} isSuper={isSuper} uid={uid} />}
      {editing && <TeamProjectForm project={project} onClose={() => setEditing(false)} />}
    </div>
  )
}
