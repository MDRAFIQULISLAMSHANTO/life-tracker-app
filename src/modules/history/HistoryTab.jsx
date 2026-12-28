'use client'

import { useState } from 'react'
import { collection, limit, query, where } from 'firebase/firestore'
import { db } from '../../lib/firebase'
import { Card, SegmentedControl } from '../../components/ui'
import { can } from '../people/permissions'
import { useLive } from '../project/client'
import { FIELD_LABELS, TEAM_STATUS } from '../project/fields'
import { FILE_LABELS } from '../files/model'
import { PAYOUT_LABELS } from '../money/model'
import { QUESTION_LABELS } from '../questions/model'
import { TASK_LABELS } from '../tasks/model'

const PAGE = 50
const when = (iso) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const shown = (field, v) => (field === 'status' && TEAM_STATUS[v]?.label) || v || 'empty'
const LABELS = { tasks: TASK_LABELS, files: FILE_LABELS, questions: QUESTION_LABELS, payouts: PAYOUT_LABELS }
const labelOf = (a, field) => (LABELS[a.area] || FIELD_LABELS)[field] || field

export function ActivityList({ rows, hideName = false }) {
  if (!rows.length) return null
  return (
    <ol className="flex flex-col gap-3">
      {rows.map((a) => (
        <li key={a.id} className="break-words text-sm" style={{ color: 'var(--text-1)' }}>
          <p><strong>{a.actorName}</strong> {a.action} {hideName ? 'this task' : a.itemName && <strong>{a.itemName}</strong>}</p>
          {a.changes.map((c) => <p key={c.field} className="whitespace-pre-line" style={{ color: 'var(--text-2)' }}>{labelOf(a, c.field)}: {c.before !== '' && `${shown(c.field, c.before)} → `}{shown(c.field, c.after)}</p>)}
          <p className="text-xs" style={{ color: 'var(--text-2)' }}>{when(a.at)}</p>
        </li>
      ))}
    </ol>
  )
}

/** Rules allow one area per query, and only a person's own entries when that is all they may see. */
function useArea(project, area, allowed, ownUid, count) {
  return useLive(allowed && `history:${project.id}:${area}:${ownUid || 'all'}:${count}`, () =>
    query(collection(db, 'projects', project.id, 'activity'), where('area', '==', area), ...(ownUid ? [where('actorId', '==', ownUid)] : []), limit(count)))
}

export default function HistoryTab({ project, me, isSuper, uid }) {
  const [filter, setFilter] = useState('all')
  const [count, setCount] = useState(PAGE)
  const ownUid = !isSuper && me?.perms?.history?.scope !== 'all' ? uid : null
  const own = (area) => ownUid || (!isSuper && me?.perms?.[area]?.scope !== 'all' ? uid : null)
  const details = useArea(project, 'project', isSuper || can(me, 'project'), ownUid, count)
  const people = useArea(project, 'members', isSuper || can(me, 'members'), ownUid, count)
  const tasks = useArea(project, 'tasks', isSuper || can(me, 'tasks'), own('tasks'), count)
  const files = useArea(project, 'files', isSuper || can(me, 'files'), own('files'), count)
  const questions = useArea(project, 'questions', isSuper || can(me, 'questions'), own('questions'), count)
  const payouts = useArea(project, 'payouts', isSuper || can(me, 'payouts'), own('payouts'), count)
  const sources = { all: [details, people, tasks, files, questions, payouts], payouts: [payouts], project: [details], members: [people], tasks: [tasks], files: [files], questions: [questions] }[filter]
  // Ids count down over time, so sorting by id puts the newest first.
  const rows = sources.flatMap((s) => s.data || []).sort((a, b) => a.id.localeCompare(b.id)).slice(0, count)
  const more = sources.some((s) => (s.data?.length || 0) >= count)

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-extrabold" style={{ color: 'var(--text-1)' }}>History</h2>
        <div className="-mx-1 max-w-full overflow-x-auto px-1"><SegmentedControl size="sm" value={filter} onChange={setFilter} options={[{ value: 'all', label: 'All' }, { value: 'tasks', label: 'Tasks' }, { value: 'files', label: 'Files' }, { value: 'questions', label: 'Questions' }, { value: 'payouts', label: 'Pay' }, { value: 'project', label: 'Details' }, { value: 'members', label: 'Access' }]} /></div>
      </div>
      {ownUid && <p className="text-sm" style={{ color: 'var(--text-2)' }}>You see the changes you made.</p>}
      {sources.some((s) => s.error) && <p role="alert" className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>Some history could not be loaded.</p>}
      {rows.length === 0 && !sources.some((s) => s.loading || s.error) && <p className="text-sm" style={{ color: 'var(--text-2)' }}>Nothing here yet.</p>}
      <ActivityList rows={rows} />
      {more && <button type="button" onClick={() => setCount((c) => c + PAGE)} className="min-h-[44px] self-start text-sm font-bold" style={{ color: 'var(--accent)' }}>Show older</button>}
    </Card>
  )
}
