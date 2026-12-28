'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Pencil, Trash2 } from 'lucide-react'
import { useToast } from '../../context/ToastContext'
import { todayKey } from '../../lib/growthMath'
import { formatInvoiceDate } from '../../lib/invoice'
import { Badge, Button, Textarea } from '../../components/ui'
import { teamApi } from '../project/client'
import { Q_STATUS, isLateQuestion, questionAbilities } from './model'

/** One question with its answer box. `who` is my access in the question's own project. */
export default function QuestionItem({ projectId, projectName, question: q, who, nameOf, frozen, onEdit }) {
  const { show } = useToast()
  const [text, setText] = useState(q.answer)
  const [writing, setWriting] = useState(false)
  const [sent, setSent] = useState(null) // the version I acted on, until the new one arrives
  const busy = sent === q.version
  const may = questionAbilities(who, q)
  const late = isLateQuestion(q, todayKey())
  const send = async (method, body, done) => {
    setSent(q.version)
    try {
      const r = await teamApi(method, `/projects/${projectId}/questions/${q.id}`, { version: q.version, ...body })
      if (r.same) setSent(null)
      setWriting(false)
      show(done)
    } catch (e) { setSent(null); show(e.message) }
  }
  const remove = () => { if (window.confirm('Delete this question? You can restore it for 30 days.')) send('DELETE', {}, 'Question moved to the trash') }
  const box = !frozen && !q.trashed && may.answer && (q.status === 'open' || writing)

  return (
    <article className="flex flex-col gap-2 rounded-xl p-3" style={{ background: 'var(--input-bg)' }}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h4 className="break-words text-sm font-bold" style={{ color: 'var(--text-1)' }}>{q.text}</h4>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs" style={{ color: 'var(--text-2)' }}>
            {projectName && <Link href={`/dashboard/projects/${projectId}?tab=questions`} className="font-bold hover:underline">{projectName}</Link>}
            {q.status !== 'open' && <Badge color={Q_STATUS[q.status].color}>{Q_STATUS[q.status].label}</Badge>}
            <span>{q.answerFrom ? `${nameOf(q.answerFrom)} must answer` : 'Nobody chosen to answer'}</span>
            {q.dueDate && q.status === 'open' && <span className="font-semibold" style={{ color: late ? 'var(--danger)' : undefined }}>{late ? 'Late · ' : 'by '}{formatInvoiceDate(q.dueDate)}</span>}
            {q.taskIds.length > 0 && q.taskIds.map((t, i) => <Link key={t} href={`/dashboard/projects/${projectId}/tasks/${t}`} className="font-bold hover:underline" style={{ color: 'var(--accent)' }}>{q.taskIds.length > 1 ? `Task ${i + 1}` : 'Linked task'}</Link>)}
          </p>
        </div>
        {!frozen && !q.trashed && onEdit && may.edit && <Button variant="ghost" style={{ padding: 0, width: 44, marginTop: -8 }} aria-label="Edit question" onClick={() => onEdit(q)}><Pencil className="h-4 w-4" /></Button>}
        {!frozen && !q.trashed && onEdit && may.remove && <Button variant="ghost" style={{ padding: 0, width: 44, marginTop: -8 }} aria-label="Delete question" onClick={remove}><Trash2 className="h-4 w-4" /></Button>}
        {!frozen && q.trashed && <Button size="sm" variant="secondary" disabled={busy} onClick={() => send('PATCH', { restore: true }, 'Question restored')}>Restore</Button>}
      </div>
      {q.why && <p className="max-w-prose whitespace-pre-line break-words text-sm" style={{ color: 'var(--text-2)' }}>{q.why}</p>}
      {q.answer && !box && <p className="max-w-prose whitespace-pre-line break-words rounded-lg p-2.5 text-sm" style={{ background: 'var(--card-bg)', color: 'var(--text-1)' }}>{q.answer}<span className="mt-1 block text-xs" style={{ color: 'var(--text-2)' }}>{nameOf(q.answeredBy)}{q.answeredAt && `, ${formatInvoiceDate(q.answeredAt.slice(0, 10))}`}</span></p>}
      {box && (
        <form className="flex flex-col gap-2 sm:flex-row sm:items-end" onSubmit={(e) => { e.preventDefault(); send('PATCH', { answer: text }, 'Answer saved') }}>
          <Textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={3000} rows={1} placeholder="Write the answer" aria-label={`Answer: ${q.text}`} style={{ minHeight: 46, background: 'var(--card-bg)' }} />
          <Button type="submit" disabled={busy || !text.trim()} className="shrink-0">{busy ? 'Saving…' : 'Save answer'}</Button>
        </form>
      )}
      {!frozen && !q.trashed && q.status !== 'open' && (
        <div className="flex flex-wrap gap-1">
          {may.answer && !writing && <Button size="sm" variant="ghost" onClick={() => { setText(q.answer); setWriting(true) }}>Change the answer</Button>}
          {writing && <Button size="sm" variant="ghost" onClick={() => setWriting(false)}>Cancel</Button>}
          {may.close && !writing && <Button size="sm" variant="ghost" disabled={busy} onClick={() => send('PATCH', { status: 'open' }, 'Question opened again')}>Open again</Button>}
        </div>
      )}
      {!frozen && !q.trashed && q.status === 'open' && may.edit && onEdit && <Button size="sm" variant="ghost" className="self-start" disabled={busy} onClick={() => send('PATCH', { status: 'closed' }, 'Question closed')}>Close without an answer</Button>}
    </article>
  )
}
