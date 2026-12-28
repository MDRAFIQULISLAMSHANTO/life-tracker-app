'use client'

import Link from 'next/link'
import { collection, query, where } from 'firebase/firestore'
import { db } from '../../lib/firebase'
import { useLive } from '../project/client'

/** On a task: the open questions it waits for. */
export default function WaitingFor({ projectId, taskId, uid, all }) {
  // Filtered here: the database can't look in two lists at once.
  const live = useLive(`waiting:${projectId}:${uid}:${all}`, () => query(collection(db, 'projects', projectId, 'questions'), where('trashed', '==', false), all ? where('status', '==', 'open') : where('visibleTo', 'array-contains', uid)))
  const rows = (live.data || []).filter((q) => q.status === 'open' && q.taskIds.includes(taskId))
  return rows.map((q) => (
    <Link key={q.id} href={`/dashboard/projects/${projectId}?tab=questions`} className="block break-words rounded-xl p-3 text-sm hover:opacity-90" style={{ background: 'var(--input-bg)', color: 'var(--text-1)' }}><strong style={{ color: 'var(--warning)' }}>Waiting for an answer:</strong> {q.text}</Link>
  ))
}
