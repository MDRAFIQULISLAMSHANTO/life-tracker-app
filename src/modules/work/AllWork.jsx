'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Download, ListChecks, Plus, SlidersHorizontal } from 'lucide-react'
import { useToast } from '../../context/ToastContext'
import { todayKey } from '../../lib/growthMath'
import { Badge, Button, Card, CardSkeleton, EmptyState, Input, PageHeader, Select, Tabs } from '../../components/ui'
import { can } from '../people/permissions'
import { projectColors } from '../project/colors'
import QuestionItem from '../questions/QuestionItem'
import { byNeed } from '../questions/model'
import { TaskSummary } from '../tasks/TaskBits'
import { STATUS, abilities, byUrgency, isOpen } from '../tasks/model'
import { StatusSelect, useSetStatus } from '../tasks/useSetStatus'
import NewTask from './NewTask'
import Timeline from './Timeline'
import { useAllWork } from './useAllWork'
import { GROUPS, VIEWS, filterTasks, groupTasks, tasksCsv } from './views'

const PAGE = 100
const compact = { minHeight: 44 }
const Dot = ({ color }) => <span aria-hidden className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />

export default function AllWork() {
  const { show } = useToast()
  const router = useRouter()
  const params = useSearchParams()
  const pick = (key, allowed, fallback) => (allowed.includes(params.get(key)) ? params.get(key) : fallback)
  const view = pick('view', ['list', 'board', 'timeline', 'questions'], 'list')
  const quick = pick('show', Object.keys(VIEWS), 'all')
  const group = pick('group', Object.keys(GROUPS), 'project')
  const project = params.get('project') || ''
  const person = params.get('person') || ''
  // The filters live in the address, so Back works and a view can be bookmarked.
  const go = (changes) => {
    const next = new URLSearchParams(params)
    Object.entries(changes).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)))
    router.replace(`/dashboard/all-work${next.size ? `?${next}` : ''}`, { scroll: false })
  }
  const [search, setSearch] = useState('')
  const [done, setDone] = useState(false)
  const [count, setCount] = useState(PAGE)
  const [filters, setFilters] = useState(false)
  const [adding, setAdding] = useState(false)
  const asked = params.get('new') === '1' // the + menu on a phone
  const w = useAllWork({ done })
  const { statusOf, setStatus, sheet } = useSetStatus()
  const today = todayKey()
  const colors = useMemo(() => projectColors(w.projects), [w.projects])
  useEffect(() => setCount(PAGE), [quick, project, person, search, group, view])

  const base = { project, person, search, uid: w.uid, today }
  // Shown where they were just put, before the server has answered.
  const tasks = w.tasks.map((t) => (statusOf(t) === t.status ? t : { ...t, status: statusOf(t) }))
  const rows = filterTasks(tasks, { ...base, view: quick }).filter((t) => done || isOpen(t.status)).sort(byUrgency)
  const open = tasks.filter((t) => isOpen(t.status))
  const counts = Object.fromEntries(Object.keys(VIEWS).map((v) => [v, filterTasks(open, { ...base, view: v }).length]))
  const words = search.trim().toLowerCase()
  const questions = w.questions.filter((q) => (q.status === 'open' || done || words) && (!project || q.projectId === project) && (!person || q.answerFrom === person) && (!words || `${q.text} ${q.why} ${q.answer}`.toLowerCase().includes(words))).sort(byNeed)
  const finished = w.projects.reduce((s, p) => s + (p.taskStats?.done || 0), 0)
  const mayAdd = w.projects.some((p) => w.isSuper || can(p.me, 'tasks', 'create'))
  const allowed = (t) => abilities(w.accessOf(t.projectId), w.tasks.find((x) => x.id === t.id && x.projectId === t.projectId)).statuses
  const original = (t) => w.tasks.find((x) => x.id === t.id && x.projectId === t.projectId)

  const download = () => {
    const url = URL.createObjectURL(new Blob(['\ufeff', tasksCsv(rows, w.nameOf)], { type: 'text/csv;charset=utf-8' }))
    Object.assign(document.createElement('a'), { href: url, download: `livio-tasks-${today}.csv` }).click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    show(`${rows.length} ${rows.length === 1 ? 'task' : 'tasks'} saved to a file`)
  }
  const row = (t, showProject) => (
    <TaskSummary projectId={t.projectId} prefix={t.prefix} task={t} person={t.leadId ? w.nameOf(t.leadId) : ''}
      extra={<>{t.parentId && <span>Part of a task</span>}{showProject && <span className="inline-flex items-center gap-1.5"><Dot color={colors.get(t.projectId)} />{t.projectName}</span>}</>} />
  )

  if (!w.loading && !w.failed && !w.projects.length) return <EmptyState icon={ListChecks} title="No team projects yet" description="Tasks from every team project you are in show here together." action={<Button onClick={() => router.push('/dashboard/projects')}>Projects</Button>} />

  return (
    <div className="space-y-4 pb-24">
      <PageHeader title="All tasks" subtitle={w.loading ? 'Loading…' : `${open.length} open, ${finished} done in ${w.projects.length} ${w.projects.length === 1 ? 'project' : 'projects'}`} icon={ListChecks}
        actions={<>
          {view !== 'questions' && rows.length > 0 && <Button variant="secondary" onClick={download}><Download className="h-4 w-4" /> Excel file</Button>}
          {mayAdd && <Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> New task</Button>}
        </>} />

      <Tabs value={view} onChange={(v) => go({ view: v === 'list' ? '' : v })} options={[{ value: 'list', label: 'List' }, { value: 'board', label: 'Board' }, { value: 'timeline', label: 'Timeline' }, { value: 'questions', label: 'Questions', count: w.questions.filter((q) => q.status === 'open').length }]} />

      {view !== 'questions' && (
        <div className="no-scrollbar -mx-3 flex gap-2 overflow-x-auto px-3 sm:mx-0 sm:px-0" role="group" aria-label="Quick views">
          {Object.entries(VIEWS).filter(([k]) => k === 'all' || k === quick || counts[k] > 0).map(([k, v]) => (
            <button key={k} type="button" aria-pressed={quick === k} onClick={() => go({ show: k === 'all' ? '' : k })} className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full px-4 text-sm font-bold"
              style={quick === k ? { background: 'var(--accent-fill)', color: '#fff' } : { background: 'var(--card-bg)', color: 'var(--text-1)', border: '1px solid var(--card-border)' }}>
              {v.label} <span className="tabular-nums" style={{ opacity: 0.75 }}>{counts[k]}</span>
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or ID" aria-label="Search" style={{ width: 'auto', flex: '1 1 150px', maxWidth: 300, minHeight: 44 }} />
        <span className="sm:hidden"><Button variant="secondary" aria-expanded={filters} onClick={() => setFilters(!filters)}><SlidersHorizontal className="h-4 w-4" /> Filter{project || person || group !== 'project' ? ' on' : ''}</Button></span>
        <div className={`${filters ? 'grid' : 'hidden'} w-full grid-cols-2 gap-2 sm:contents`}>
        <Select aria-label="Project" value={project} onChange={(e) => go({ project: e.target.value })} className="sm:!w-auto" style={compact}><option value="">All projects</option>{w.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
        {w.people.length > 1 && <Select aria-label="Person" value={person} onChange={(e) => go({ person: e.target.value })} className="sm:!w-auto" style={compact}><option value="">Everyone</option>{w.people.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}{view !== 'questions' && <option value="nobody">No person</option>}</Select>}
        {view === 'list' && <Select aria-label="Group" value={group} onChange={(e) => go({ group: e.target.value === 'project' ? '' : e.target.value })} className="sm:!w-auto" style={compact}>{Object.entries(GROUPS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>}
        <Button variant="ghost" aria-pressed={done} onClick={() => setDone(!done)}>{view === 'questions' ? (done ? 'Hide answered' : 'Show answered') : done ? 'Hide finished' : 'Show finished'}</Button>
        </div>
      </div>

      {w.failed && <p role="alert" className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>Some projects could not be loaded. Reload to try again.</p>}
      {w.full && <p className="text-sm" style={{ color: 'var(--text-2)' }}>A project has more than 500 open tasks. Open it to see them all.</p>}
      {w.loading && !w.tasks.length && <CardSkeleton />}
      {!w.loading && view !== 'questions' && rows.length === 0 && <Card><p className="text-sm" style={{ color: 'var(--text-2)' }}>No task matches. <button type="button" className="min-h-[44px] font-bold underline" style={{ color: 'var(--accent)' }} onClick={() => { setSearch(''); router.replace(`/dashboard/all-work${view === 'list' ? '' : `?view=${view}`}`) }}>Clear the filters</button></p></Card>}

      {view === 'list' && groupTasks(rows.slice(0, count), group, { nameOf: w.nameOf, today }).map((g) => (
        <Card key={g.key} as="section" className="flex flex-col gap-1">
          <h2 className="mb-1 flex items-center gap-2 text-base font-extrabold" style={{ color: 'var(--text-1)' }}>{g.projectId && <Dot color={colors.get(g.projectId)} />}{g.label} <span className="text-sm font-semibold tabular-nums" style={{ color: 'var(--text-2)' }}>{g.items.length}</span></h2>
          {g.items.map((t) => (
            <div key={`${t.projectId}${t.id}`} className="flex min-h-[56px] items-center gap-3 border-t py-2" style={{ borderColor: 'var(--card-border)' }}>
              {row(t, group !== 'project')}
              {allowed(t).length > 0 ? <StatusSelect task={t} status={t.status} allowed={allowed(t)} onChange={(x, s) => setStatus(original(x), s)} style={{ width: 'auto', maxWidth: 'min(9.5rem, 34vw)' }} /> : <Badge color={STATUS[t.status].color}>{STATUS[t.status].label}</Badge>}
            </div>
          ))}
        </Card>
      ))}
      {view === 'list' && rows.length > count && <Button variant="secondary" onClick={() => setCount((n) => n + PAGE)}>Show {Math.min(PAGE, rows.length - count)} more of {rows.length}</Button>}

      {view === 'board' && (rows.length > 0 || !w.loading) && (
        <div className="-mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-2">
          {Object.keys(STATUS).filter((s) => (['todo', 'doing', 'review'].includes(s) || rows.some((t) => t.status === s))).map((s) => {
            const items = rows.filter((t) => t.status === s)
            return (
              <section key={s} className="flex w-[86%] shrink-0 snap-center flex-col gap-2 rounded-2xl p-3 sm:w-[270px]" style={{ background: 'var(--input-bg)' }} onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault()
                  const t = rows.find((x) => `${x.projectId}/${x.id}` === e.dataTransfer.getData('text/plain'))
                  if (!t || t.status === s) return
                  if (allowed(t).includes(s)) setStatus(original(t), s)
                  else show(`You can’t move this task to ${STATUS[s].label}.`)
                }}>
                <h2 className="flex justify-between px-1 text-sm font-bold" style={{ color: 'var(--text-1)' }}>{STATUS[s].label} <span className="tabular-nums" style={{ color: 'var(--text-2)' }}>{items.length}</span></h2>
                {items.length === 0 && <p className="px-1 py-2 text-sm" style={{ color: 'var(--text-2)' }}>Nothing here</p>}
                {items.slice(0, count).map((t) => (
                  <div key={`${t.projectId}${t.id}`} draggable={allowed(t).length > 0} onDragStart={(e) => { e.dataTransfer.setData('text/plain', `${t.projectId}/${t.id}`); e.dataTransfer.effectAllowed = 'move' }}
                    className={`flex flex-col gap-2 rounded-xl p-3 ${allowed(t).length ? 'cursor-grab' : ''}`} style={{ background: 'var(--card-bg)', border: '1px solid var(--card-border)' }}>
                    {row(t, true)}
                    {allowed(t).length > 0 && <StatusSelect task={t} status={t.status} allowed={allowed(t)} onChange={(x, to) => setStatus(original(x), to)} />}
                  </div>
                ))}
                {items.length > count && <Button size="sm" variant="ghost" onClick={() => setCount((n) => n + PAGE)}>Show more</Button>}
              </section>
            )
          })}
        </div>
      )}
      {view === 'timeline' && rows.length > 0 && <Timeline tasks={rows} colors={colors} today={today} />}
      {view === 'questions' && (questions.length || !w.loading) && (questions.length
        ? <Card className="flex flex-col gap-2">{questions.map((q) => <QuestionItem key={`${q.projectId}${q.id}`} projectId={q.projectId} projectName={q.projectName} question={q} who={w.accessOf(q.projectId)} nameOf={w.nameOf} />)}</Card>
        : <Card><p className="text-sm" style={{ color: 'var(--text-2)' }}>No questions here.</p></Card>)}
      {(adding || (asked && !w.loading)) && <NewTask projects={w.projects} membersOf={w.membersOf} isSuper={w.isSuper} start={project} onClose={() => { setAdding(false); if (asked) go({ new: '' }) }} />}
      {sheet}
    </div>
  )
}
