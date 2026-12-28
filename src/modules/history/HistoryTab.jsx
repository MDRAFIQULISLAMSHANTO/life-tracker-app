'use client'

import { useState } from 'react'
import { collection, limit, query, where } from 'firebase/firestore'
import { db } from '../../lib/firebase'
import { Card, SegmentedControl } from '../../components/ui'
import { can } from '../people/permissions'
import { useLive } from '../project/client'
import { FIELD_LABELS, TEAM_STATUS } from '../project/fields'

const PAGE = 50
const when = (iso) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const shown = (field, v) => (field === 'status' ? TEAM_STATUS[v]?.label : v) || 'empty'

/** Rules allow one area per query, and only a person's own entries when that is all they may see. */
function useArea(project, area, allowed, ownUid, count) {
  return useLive(allowed && `history:${project.id}:${area}:${ownUid || 'all'}:${count}`, () =>
    query(collection(db, 'projects', project.id, 'activity'), where('area', '==', area), ...(ownUid ? [where('actorId', '==', ownUid)] : []), limit(count)))
}

export default function HistoryTab({ project, me, isSuper, uid }) {
  const [filter, setFilter] = useState('all')
  const [count, setCount] = useState(PAGE)
  const ownUid = !isSuper && me?.perms?.history?.scope !== 'all' ? uid : null
  const details = useArea(project, 'project', isSuper || can(me, 'project'), ownUid, count)
  const people = useArea(project, 'members', isSuper || can(me, 'members'), ownUid, count)
  const sources = { all: [details, people], project: [details], members: [people] }[filter]
  // Ids count down over time, so sorting by id puts the newest first.
  const rows = sources.flatMap((s) => s.data || []).sort((a, b) => a.id.localeCompare(b.id)).slice(0, count)
  const more = sources.some((s) => (s.data?.length || 0) >= count)

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-extrabold" style={{ color: 'var(--text-1)' }}>History</h2>
        <SegmentedControl size="sm" value={filter} onChange={setFilter} options={[{ value: 'all', label: 'All' }, { value: 'project', label: 'Details' }, { value: 'members', label: 'Access' }]} />
      </div>
      {ownUid && <p className="text-sm" style={{ color: 'var(--text-2)' }}>You see the changes you made.</p>}
      {sources.some((s) => s.error) && <p role="alert" className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>Some history could not be loaded.</p>}
      {rows.length === 0 && !sources.some((s) => s.loading || s.error) && <p className="text-sm" style={{ color: 'var(--text-2)' }}>Nothing here yet.</p>}
      <ol className="flex flex-col gap-3">
        {rows.map((a) => (
          <li key={a.id} className="break-words text-sm" style={{ color: 'var(--text-1)' }}>
            <p><strong>{a.actorName}</strong> {a.action} {a.itemName && <strong>{a.itemName}</strong>}</p>
            {a.changes.map((c) => <p key={c.field} style={{ color: 'var(--text-2)' }}>{FIELD_LABELS[c.field] || c.field}: {c.before !== '' && `${shown(c.field, c.before)} → `}{shown(c.field, c.after)}</p>)}
            <p className="text-xs" style={{ color: 'var(--text-2)' }}>{when(a.at)}</p>
          </li>
        ))}
      </ol>
      {more && <button type="button" onClick={() => setCount((c) => c + PAGE)} className="min-h-[44px] self-start text-sm font-bold" style={{ color: 'var(--accent)' }}>Show older</button>}
    </Card>
  )
}
