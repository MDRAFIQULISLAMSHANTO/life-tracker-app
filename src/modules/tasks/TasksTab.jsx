'use client'

import { useMemo, useRef, useState } from 'react'
import { collection, limit, query, where } from 'firebase/firestore'
import { ArrowDown, ArrowUp, Plus } from 'lucide-react'
import { useToast } from '../../context/ToastContext'
import { db } from '../../lib/firebase'
import { todayKey } from '../../lib/growthMath'
import { Badge, Button, Card, Input, SegmentedControl, Select } from '../../components/ui'
import { can } from '../people/permissions'
import { teamApi, useLive } from '../project/client'
import { TaskSummary, isLate } from './TaskBits'
import { PRIORITY, STATUS, abilities, byHand, byUrgency, rankAt } from './model'
import { StatusSelect, useSetStatus } from './useSetStatus'

const PAGE = 200
const SHOW = { all: 'All tasks', mine: 'My tasks', late: 'Late', blocked: 'Blocked', nobody: 'No person', nodate: 'No date' }
const GROUP = { status: 'By status', person: 'By person', date: 'By date', priority: 'By priority' }
const SORT = { date: 'Sort: deadline', hand: 'Sort: by hand' }
const SORT_KEY = 'livio:taskSort'
const savedSort = () => { try { return localStorage.getItem(SORT_KEY) === 'hand' ? 'hand' : 'date' } catch { return 'date' } }
const small = { width: 'auto', minHeight: 40, fontSize: 16 }

function groupOf(by, t, status, nameOf, today) {
  if (by === 'person') return t.leadId ? { key: nameOf(t.leadId), label: nameOf(t.leadId) } : { key: '~', label: 'No person' }
  if (by === 'priority') return { key: String(Object.keys(PRIORITY).indexOf(t.priority)), label: PRIORITY[t.priority].label }
  if (by === 'date') {
    if (!t.dueDate) return { key: '4', label: 'No date' }
    if (isLate(t, today)) return { key: '0', label: 'Late' }
    if (t.dueDate <= today) return { key: '1', label: 'Today' }
    const week = new Date(Date.parse(today) + 7 * 86400000).toISOString().slice(0, 10)
    return t.dueDate <= week ? { key: '2', label: 'Next 7 days' } : { key: '3', label: 'Later' }
  }
  return { key: String(Object.keys(STATUS).indexOf(status)), label: STATUS[status].label, color: STATUS[status].color }
}

/** Changes person, priority or deadline of many tasks, one request each, and says what failed. */
function BulkBar({ project, picked, total, people, onAll, onDone }) {
  const { show } = useToast()
  const [field, setField] = useState('leadId')
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const run = async () => {
    setBusy(true)
    let failed = 0
    let why = ''
    for (const t of picked) {
      try { await teamApi('PATCH', `/projects/${project.id}/tasks/${t.id}`, { version: t.version, fields: { [field]: value } }) } catch (e) { failed += 1; why = e.message }
    }
    setBusy(false)
    show(failed ? `${picked.length - failed} changed, ${failed} not: ${why}` : `${picked.length} ${picked.length === 1 ? 'task' : 'tasks'} changed`)
    onDone()
  }
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl p-3" style={{ background: 'var(--input-bg)' }}>
      <strong className="text-sm" style={{ color: 'var(--text-1)' }}>{picked.length} selected</strong>
      {picked.length < total && <Button size="sm" variant="ghost" onClick={onAll}>Select all {total}</Button>}
      <Select aria-label="What to change" value={field} style={small} onChange={(e) => { setField(e.target.value); setValue(e.target.value === 'priority' ? 'normal' : '') }}>
        <option value="leadId">Give to</option><option value="reviewerId">Reviewer</option><option value="priority">Priority</option><option value="dueDate">Deadline</option>
      </Select>
      {field === 'dueDate' ? <Input type="date" aria-label="New deadline" value={value} onChange={(e) => setValue(e.target.value)} style={small} /> : (
        <Select aria-label="New value" value={value} onChange={(e) => setValue(e.target.value)} style={small}>
          {['leadId', 'reviewerId'].includes(field) ? [<option key="" value="">Nobody</option>, ...people.filter((m) => can(m, 'tasks')).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)]
            : Object.entries(PRIORITY).map(([k, p]) => <option key={k} value={k}>{p.label}</option>)}
        </Select>
      )}
      <Button size="sm" disabled={busy || !picked.length} onClick={run}>{busy ? 'Saving…' : 'Change'}</Button>
      <Button size="sm" variant="ghost" onClick={onDone}>Cancel</Button>
    </div>
  )
}

export default function TasksTab({ project, me, isSuper, uid, people, nameOf }) {
  const { show } = useToast()
  const [view, setView] = useState('list')
  const [search, setSearch] = useState('')
  const [only, setOnly] = useState('all')
  const [person, setPerson] = useState('')
  const [group, setGroup] = useState('status')
  const [shelf, setShelf] = useState('open') // open | done (with finished ones) | trash
  const [count, setCount] = useState(PAGE)
  const [picking, setPicking] = useState(null)
  const [sort, setSort] = useState(savedSort)
  const [moved, setMoved] = useState({}) // id: { rank, version }, shown until the task itself has a new version
  const [title, setTitle] = useState('')
  const [adding, setAdding] = useState(false)
  const keyRef = useRef(null)
  const { statusOf, setStatus, sheet } = useSetStatus(project.id)

  const who = { uid, me, isSuper }
  const all = isSuper || me?.perms?.tasks?.scope === 'all'
  const mayAdd = (isSuper || can(me, 'tasks', 'create')) && !project.trashed
  const mayDelete = isSuper || can(me, 'tasks', 'delete')
  const manage = (isSuper || (all && can(me, 'tasks', 'edit'))) && !project.trashed
  const load = (name, wanted, n, ...w) => [wanted && `tasks:${project.id}:${uid}:${all}:${name}:${n}`, () => query(collection(db, 'projects', project.id, 'tasks'), ...(all ? [] : [where('visibleTo', 'array-contains', uid)]), ...w, limit(n))]
  const openTasks = useLive(...load('open', shelf !== 'trash', count, where('trashed', '==', false), where('open', '==', true)))
  const finished = useLive(...load('done', shelf === 'done', count, where('trashed', '==', false), where('open', '==', false)))
  const trash = useLive(...load('trash', shelf === 'trash', count, where('trashed', '==', true)))
  const sources = { open: [openTasks], done: [openTasks, finished], trash: [trash] }[shelf]
  const today = todayKey()

  const rows = useMemo(() => {
    const list = sources.flatMap((s) => s.data || []).filter((t) => !t.purging)
    const ids = new Set(list.map((t) => t.id))
    const words = search.trim().toLowerCase()
    const filtered = words || only !== 'all' || person
    const placed = list.map((t) => (moved[t.id]?.version === t.version ? { ...t, rank: moved[t.id].rank } : t))
    return placed.filter((t) => {
      // Parts show inside their task, unless someone is looking for something.
      if (!filtered && t.parentId && ids.has(t.parentId)) return false
      if (words && !`${project.taskPrefix}-${t.number} ${t.title} ${t.tags.join(' ')}`.toLowerCase().includes(words)) return false
      if (person && t.leadId !== person && !t.assigneeIds.includes(person) && t.reviewerId !== person) return false
      return { all: true, mine: t.leadId === uid || t.assigneeIds.includes(uid) || t.reviewerId === uid, late: isLate(t, today), blocked: t.status === 'blocked', nobody: !t.leadId, nodate: !t.dueDate }[only]
    }).sort(sort === 'hand' && shelf !== 'trash' ? byHand : byUrgency)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openTasks, finished, trash, shelf, search, only, person, uid, today, project.taskPrefix, sort, moved])

  const add = async (e) => {
    e.preventDefault()
    if (!title.trim() || adding) return
    setAdding(true)
    // The same key until it works: trying again after a lost answer never adds it twice.
    keyRef.current ||= crypto.randomUUID()
    try {
      await teamApi('POST', `/projects/${project.id}/tasks`, { fields: { title: title.trim() } }, { 'Idempotency-Key': keyRef.current })
      keyRef.current = null
      setTitle('')
    } catch (err) { show(err.message) }
    setAdding(false)
  }
  const restore = async (t) => {
    try { await teamApi('PATCH', `/projects/${project.id}/tasks/${t.id}`, { version: t.version, restore: true }); show('Task restored') } catch (e) { show(e.message) }
  }

  /** Puts `t` at place `to` in the list it is shown in. Only this one task changes. */
  const place = async (t, items, to) => {
    const others = items.filter((x) => x.id !== t.id)
    const rank = rankAt(others, to, (project.taskCounter || 0) + 1)
    setMoved((m) => ({ ...m, [t.id]: { rank, version: t.version } }))
    try { await teamApi('PATCH', `/projects/${project.id}/tasks/${t.id}`, { version: t.version, move: rank }) } catch (e) {
      setMoved(({ [t.id]: gone, ...rest }) => rest)
      show(e.message)
    }
  }
  const byHandNow = sort === 'hand' && manage
  const arrows = (t, items) => {
    if (!byHandNow || items.length < 2) return null
    const at = items.indexOf(t)
    const waiting = moved[t.id]?.version === t.version
    return (
      <span className="flex shrink-0">
        {[[ArrowUp, -1, 'up'], [ArrowDown, 1, 'down']].map(([Icon, step, word]) => (
          <button key={word} type="button" aria-label={`Move ${t.title} ${word}`} disabled={waiting || at + step < 0 || at + step >= items.length} onClick={() => place(t, items, at + step)}
            className="flex h-11 w-11 items-center justify-center rounded-lg disabled:opacity-30" style={{ color: 'var(--text-2)' }}><Icon className="h-4 w-4" aria-hidden /></button>
        ))}
      </span>
    )
  }

  const summary = (t) => <TaskSummary projectId={project.id} prefix={project.taskPrefix} task={t} person={t.leadId ? nameOf(t.leadId) : ''} extra={t.parentId && <span>Part of a task</span>} />
  const allowed = (t) => (project.trashed ? [] : abilities(who, t).statuses)
  const groups = useMemo(() => {
    const map = new Map()
    rows.forEach((t) => {
      const g = groupOf(group, t, statusOf(t), nameOf, today)
      if (!map.has(g.key)) map.set(g.key, { ...g, items: [] })
      map.get(g.key).items.push(t)
    })
    return [...map.values()].sort((a, b) => a.key.localeCompare(b.key))
    // statusOf and nameOf change with every render, like the lists they read.
  }, [rows, group, statusOf, nameOf, today])

  const columns = Object.keys(STATUS).filter((s) => ['todo', 'doing', 'review', 'changes', 'blocked', 'done'].includes(s) || rows.some((t) => statusOf(t) === s))
  const failed = sources.some((s) => s.error)
  const loading = sources.some((s) => s.loading)
  const picked = picking ? rows.filter((t) => picking.has(t.id)) : []
  const toggle = (id) => setPicking((p) => { const n = new Set(p); if (!n.delete(id)) n.add(id); return n })

  return (
    <div className="flex flex-col gap-4">
      {mayAdd && (
        <form onSubmit={add} className="flex gap-2">
          <Input value={title} onChange={(e) => { setTitle(e.target.value); keyRef.current = null }} maxLength={200} placeholder="Add a task and press Enter" aria-label="New task" readOnly={adding} />
          <Button type="submit" disabled={!title.trim() || adding}><Plus className="h-4 w-4" /> Add</Button>
        </form>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <SegmentedControl value={view} onChange={(v) => { setView(v); setPicking(null); if (shelf === 'trash') setShelf('open') }} options={[{ value: 'list', label: 'List' }, { value: 'board', label: 'Board' }]} />
        <Input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search" aria-label="Search tasks" style={{ ...small, width: 150 }} />
        <Select aria-label="Show" value={only} onChange={(e) => setOnly(e.target.value)} style={small}>{Object.entries(SHOW).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
        {people.length > 1 && <Select aria-label="Person" value={person} onChange={(e) => setPerson(e.target.value)} style={small}><option value="">Everyone</option>{people.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select>}
        {view === 'list' && shelf !== 'trash' && <Select aria-label="Group" value={group} onChange={(e) => setGroup(e.target.value)} style={small}>{Object.entries(GROUP).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>}
        {shelf !== 'trash' && <Select aria-label="Sort" value={sort} onChange={(e) => { setSort(e.target.value); try { localStorage.setItem(SORT_KEY, e.target.value) } catch { /* only remembered for now */ } }} style={small}>{Object.entries(SORT).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>}
        <Button size="sm" variant="ghost" aria-pressed={shelf === 'done'} onClick={() => setShelf(shelf === 'done' ? 'open' : 'done')}>{shelf === 'done' ? 'Hide finished' : 'Show finished'}</Button>
        {mayDelete && view === 'list' && <Button size="sm" variant="ghost" onClick={() => { setPicking(null); setShelf(shelf === 'trash' ? 'open' : 'trash') }}>{shelf === 'trash' ? 'Leave trash' : 'Trash'}</Button>}
        {manage && view === 'list' && shelf !== 'trash' && !picking && rows.length > 1 && <Button size="sm" variant="ghost" onClick={() => setPicking(new Set())}>Select</Button>}
      </div>
      {picking && <BulkBar project={project} picked={picked} total={rows.length} onAll={() => setPicking(new Set(rows.map((t) => t.id)))} people={people} onDone={() => setPicking(null)} />}
      {failed && <p role="alert" className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>Tasks could not be loaded. Reload to try again.</p>}
      {!failed && !loading && rows.length === 0 && (view === 'list' || shelf === 'trash') && (
        <Card><p className="text-sm" style={{ color: 'var(--text-2)' }}>{shelf === 'trash' ? 'The trash is empty.' : search || only !== 'all' || person ? 'No task matches.' : mayAdd ? 'No tasks yet. Type the first one above.' : 'No tasks yet.'}</p></Card>
      )}

      {shelf === 'trash' && rows.length > 0 && (
        <Card className="flex flex-col gap-2">
          <p className="text-sm" style={{ color: 'var(--text-2)' }}>Deleted tasks are erased for good after 30 days.</p>
          {rows.map((t) => (
            <div key={t.id} className="flex min-h-[52px] items-center gap-3 rounded-xl px-3 py-2" style={{ background: 'var(--input-bg)' }}>
              <span className="min-w-0 flex-1 break-words text-sm font-bold" style={{ color: 'var(--text-1)' }}>{project.taskPrefix}-{t.number} {t.title}</span>
              {!project.trashed && <Button size="sm" variant="secondary" onClick={() => restore(t)}>Restore</Button>}
            </div>
          ))}
        </Card>
      )}

      {shelf !== 'trash' && view === 'list' && groups.map((g) => (
        <Card key={g.key} as="section" className="flex flex-col gap-2">
          <h3 className="flex items-center gap-2 text-sm font-extrabold" style={{ color: g.color || 'var(--text-1)' }}>{g.label} <span style={{ color: 'var(--text-2)' }}>{g.items.length}</span></h3>
          {g.items.map((t) => (
            <div key={t.id} className="flex min-h-[56px] flex-wrap items-center gap-x-3 gap-y-1 rounded-xl px-3 py-2" style={{ background: 'var(--input-bg)' }}>
              {picking && <input type="checkbox" className="h-5 w-5 shrink-0" checked={picking.has(t.id)} onChange={() => toggle(t.id)} aria-label={`Select ${t.title}`} />}
              {summary(t)}
              {!picking && arrows(t, g.items)}
              {!picking && (allowed(t).length > 0
                ? <StatusSelect task={t} status={statusOf(t)} allowed={allowed(t)} onChange={setStatus} style={{ width: 'auto', maxWidth: 'min(9.5rem, 34vw)', backgroundColor: 'var(--card-bg)' }} />
                : group !== 'status' && <Badge color={STATUS[statusOf(t)].color}>{STATUS[statusOf(t)].label}</Badge>)}
            </div>
          ))}
        </Card>
      ))}

      {shelf !== 'trash' && view === 'board' && (
        <div className="-mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-2">
          {columns.map((c) => {
            const items = rows.filter((t) => statusOf(t) === c)
            return (
              <section key={c} className="flex w-[86%] shrink-0 snap-center flex-col gap-2 rounded-2xl p-3 sm:w-[250px]" style={{ background: 'var(--input-bg)' }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault()
                  const t = rows.find((x) => x.id === e.dataTransfer.getData('text/plain'))
                  if (!t || statusOf(t) === c) return
                  if (allowed(t).includes(c)) setStatus(t, c)
                  else show(c === 'done' && t.reviewerId ? 'Only the reviewer or an admin can mark this task as done.' : `You can’t move this task to ${STATUS[c].label}.`)
                }}>
                <h3 className="flex justify-between px-1 text-sm font-bold" style={{ color: 'var(--text-1)' }}>{STATUS[c].label} {(c !== 'done' || shelf === 'done') && <span style={{ color: 'var(--text-2)' }}>{items.length}</span>}</h3>
                {c === 'done' && shelf !== 'done' ? <button type="button" onClick={() => setShelf('done')} className="min-h-[44px] px-1 text-left text-sm font-bold" style={{ color: 'var(--accent)' }}>Show finished</button>
                  : items.length === 0 && <p className="px-1 py-2 text-sm" style={{ color: 'var(--text-2)' }}>Nothing here</p>}
                {items.map((t) => (
                  <div key={t.id} draggable={byHandNow || allowed(t).length > 0}
                    onDrop={(e) => {
                      // On a card of the same column: take its place. Anything else is the column's.
                      const from = items.findIndex((x) => x.id === e.dataTransfer.getData('text/plain'))
                      if (!byHandNow || from < 0) return
                      e.preventDefault(); e.stopPropagation()
                      const target = items.indexOf(t)
                      if (from !== target && moved[items[from].id]?.version !== items[from].version) place(items[from], items, target)
                    }}
                    onDragStart={(e) => { e.dataTransfer.setData('text/plain', t.id); e.dataTransfer.effectAllowed = 'move' }}
                    className={`flex flex-col gap-2 rounded-xl p-3 ${byHandNow || allowed(t).length ? 'cursor-grab' : ''}`} style={{ background: 'var(--card-bg)', border: '1px solid var(--card-border)' }}>
                    <div className="flex items-start gap-1">{summary(t)}{arrows(t, items)}</div>
                    {allowed(t).length > 0 && <StatusSelect task={t} status={statusOf(t)} allowed={allowed(t)} onChange={setStatus} />}
                  </div>
                ))}
              </section>
            )
          })}
        </div>
      )}
      {sources.some((s) => (s.data?.length || 0) >= count) && <Button variant="secondary" className="self-start" onClick={() => setCount((n) => n + PAGE)}>Load more</Button>}
      {sheet}
    </div>
  )
}
