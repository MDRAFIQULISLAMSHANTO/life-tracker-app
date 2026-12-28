'use client'

import { useRef, useState } from 'react'
import { collection, limit, orderBy, query } from 'firebase/firestore'
import { useToast } from '../../context/ToastContext'
import { db } from '../../lib/firebase'
import { Button, Card, Select, Textarea } from '../../components/ui'
import { teamApi, useLive } from '../project/client'
import { memberSees } from './model'

const PAGE = 50
const when = (iso) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const link = 'min-h-[36px] text-xs font-bold'

function Composer({ url, parentId, people, onDone, label }) {
  const { show } = useToast()
  const [text, setText] = useState('')
  const [mentioned, setMentioned] = useState([])
  const [busy, setBusy] = useState(false)
  const keyRef = useRef(null)
  const send = async (e) => {
    e.preventDefault()
    setBusy(true)
    keyRef.current ||= crypto.randomUUID()
    try {
      // A name deleted from the text again is no mention.
      const mentionIds = mentioned.filter((m) => text.includes(`@${m.name}`)).map((m) => m.id)
      await teamApi('POST', url, { text, mentionIds, parentId, key: keyRef.current })
      keyRef.current = null
      setText(''); setMentioned([])
      onDone?.()
    } catch (err) { show(err.message) }
    setBusy(false)
  }
  const mention = (id) => {
    const m = people.find((p) => p.id === id)
    if (!m) return
    setMentioned((v) => [...v.filter((x) => x.id !== id), m])
    setText((t) => `${t}${t && !t.endsWith(' ') ? ' ' : ''}@${m.name} `)
  }
  return (
    <form onSubmit={send} className="flex flex-col gap-2">
      <Textarea value={text} onChange={(e) => { setText(e.target.value); keyRef.current = null }} maxLength={4000} rows={2} aria-label={label} placeholder={label} readOnly={busy} style={{ minHeight: 64 }} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        {people.length > 0 ? <Select aria-label="Mention someone" value="" onChange={(e) => mention(e.target.value)} style={{ width: 'auto', minHeight: 40 }}><option value="">@ Mention</option>{people.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select> : <span />}
        <Button type="submit" size="sm" disabled={busy || !text.trim()}>{busy ? 'Sending…' : 'Send'}</Button>
      </div>
    </form>
  )
}

function Comment({ c, url, uid, mayRemove, onReply }) {
  const { show } = useToast()
  const [editing, setEditing] = useState(null)
  const run = async (method, body) => {
    try { await teamApi(method, url, { id: c.id, ...body }); setEditing(null) } catch (e) { show(e.message) }
  }
  if (c.deletedAt) return <p className="text-sm italic" style={{ color: 'var(--text-2)' }}>Comment deleted</p>
  return (
    <div className="min-w-0">
      <p className="text-xs" style={{ color: 'var(--text-2)' }}><strong className="text-sm" style={{ color: 'var(--text-1)' }}>{c.authorName}</strong> {when(c.createdAt)}{c.editedAt && ' · edited'}</p>
      {editing === null ? <p className="whitespace-pre-line break-words text-sm" style={{ color: 'var(--text-1)' }}>{c.text}</p> : (
        <form className="flex flex-col gap-2 py-1" onSubmit={(e) => { e.preventDefault(); run('PATCH', { text: editing }) }}>
          <Textarea aria-label="Edit comment" value={editing} onChange={(e) => setEditing(e.target.value)} maxLength={4000} rows={2} />
          <span className="flex gap-2"><Button type="submit" size="sm" disabled={!editing.trim()}>Save</Button><Button size="sm" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button></span>
        </form>
      )}
      {editing === null && (
        <span className="flex gap-4" style={{ color: 'var(--text-2)' }}>
          {onReply && <button type="button" className={link} onClick={onReply}>Reply</button>}
          {c.authorId === uid && <button type="button" className={link} onClick={() => setEditing(c.text)}>Edit</button>}
          {(c.authorId === uid || mayRemove) && <button type="button" className={link} onClick={() => window.confirm('Delete this comment?') && run('DELETE')}>Delete</button>}
        </span>
      )}
    </div>
  )
}

export default function Comments({ projectId, task, uid, may, people }) {
  const [count, setCount] = useState(PAGE)
  const [replying, setReplying] = useState(null)
  const live = useLive(`comments:${projectId}:${task.id}:${uid}:${count}`, () => query(collection(db, 'projects', projectId, 'tasks', task.id, 'comments'), orderBy('createdAt', 'desc'), limit(count)))
  const url = `/projects/${projectId}/tasks/${task.id}/comments`
  const all = [...(live.data || [])].reverse()
  const ids = new Set(all.map((c) => c.id))
  const repliesOf = (id) => all.filter((c) => c.parentId === id && !c.deletedAt)
  const top = all.filter((c) => (!c.parentId || !ids.has(c.parentId)) && (!c.deletedAt || repliesOf(c.id).length))
  const others = people.filter((m) => m.id !== uid && memberSees(m, m.id, task))
  return (
    <Card as="section" className="flex flex-col gap-4">
      <h2 className="text-lg font-extrabold" style={{ color: 'var(--text-1)' }}>Comments</h2>
      {live.error && <p role="alert" className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>Comments could not be loaded.</p>}
      {(live.data?.length || 0) >= count && <button type="button" className={`${link} self-start`} style={{ color: 'var(--accent)' }} onClick={() => setCount((n) => n + PAGE)}>Show older</button>}
      {!live.loading && !live.error && top.length === 0 && <p className="text-sm" style={{ color: 'var(--text-2)' }}>No comments yet.</p>}
      {top.map((c) => (
        <div key={c.id} className="flex flex-col gap-2">
          <Comment c={c} url={url} uid={uid} mayRemove={may.remove} onReply={may.comment && !c.parentId ? () => setReplying(replying === c.id ? null : c.id) : null} />
          {(repliesOf(c.id).length > 0 || replying === c.id) && (
            <div className="ml-3 flex flex-col gap-2 pl-3" style={{ borderLeft: '2px solid var(--card-border)' }}>
              {repliesOf(c.id).map((r) => <Comment key={r.id} c={r} url={url} uid={uid} mayRemove={may.remove} />)}
              {replying === c.id && <Composer url={url} parentId={c.id} people={others} label="Write a reply" onDone={() => setReplying(null)} />}
            </div>
          )}
        </div>
      ))}
      {may.comment && <Composer url={url} parentId="" people={others} label="Write a comment" />}
    </Card>
  )
}
