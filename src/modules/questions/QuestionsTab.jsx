'use client'

import { useMemo, useRef, useState } from 'react'
import { collection, limit, query, where } from 'firebase/firestore'
import { Plus } from 'lucide-react'
import { useToast } from '../../context/ToastContext'
import { db } from '../../lib/firebase'
import { Button, Card, Field, Input, Select, Sheet, Textarea } from '../../components/ui'
import { can } from '../people/permissions'
import { teamApi, useLive } from '../project/client'
import QuestionItem from './QuestionItem'
import { EMPTY_QUESTION, byNeed } from './model'

const KEYS = Object.keys(EMPTY_QUESTION)
const pick = (q) => Object.fromEntries(KEYS.map((k) => [k, q[k]]))
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

function QuestionForm({ project, question, people, nameOf, uid, tasksQuery, onClose }) {
  const { show } = useToast()
  const [form, setForm] = useState(() => pick(question || EMPTY_QUESTION))
  const [base, setBase] = useState(() => ({ version: question?.version, fields: form }))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const keyRef = useRef(null)
  const tasks = useLive(tasksQuery && `qtasks:${project.id}:${uid}`, tasksQuery)
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  const changed = KEYS.filter((k) => !same(form[k], base.fields[k]))
  const title = (id) => { const t = (tasks.data || []).find((x) => x.id === id); return t ? `${project.taskPrefix}-${t.number} ${t.title}` : 'A linked task' }
  const submit = async (e) => {
    e.preventDefault()
    setBusy(true); setError('')
    try {
      if (question) await teamApi('PATCH', `/projects/${project.id}/questions/${question.id}`, { version: base.version, fields: Object.fromEntries(changed.map((k) => [k, form[k]])) })
      else {
        keyRef.current ||= crypto.randomUUID()
        await teamApi('POST', `/projects/${project.id}/questions`, { fields: form }, { 'Idempotency-Key': keyRef.current })
      }
      show('Question saved')
      onClose()
    } catch (err) {
      setError(err.message)
      if (err.status === 409 && err.current) {
        const theirs = pick(err.current)
        setForm((f) => ({ ...theirs, ...Object.fromEntries(changed.map((k) => [k, f[k]])) }))
        setBase({ version: err.current.version, fields: theirs })
      }
      setBusy(false)
    }
  }
  return (
    <Sheet open onClose={onClose} title={question ? 'Edit question' : 'Ask a question'}>
      <form onSubmit={submit} className="flex flex-col gap-3.5">
        <Field label="Question" htmlFor="qu-text"><Textarea id="qu-text" value={form.text} onChange={(e) => set('text', e.target.value)} maxLength={500} rows={2} required placeholder="Which message channel comes first?" /></Field>
        <Field label="Why it matters" htmlFor="qu-why"><Textarea id="qu-why" value={form.why} onChange={(e) => set('why', e.target.value)} maxLength={1000} rows={2} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Who must answer" htmlFor="qu-who">
            <Select id="qu-who" value={form.answerFrom} onChange={(e) => set('answerFrom', e.target.value)}>
              <option value="">Nobody yet</option>
              {people.filter((m) => can(m, 'questions')).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              {form.answerFrom && !people.some((m) => m.id === form.answerFrom) && <option value={form.answerFrom}>{nameOf(form.answerFrom)}</option>}
            </Select>
          </Field>
          <Field label="Answer by" htmlFor="qu-due"><Input id="qu-due" type="date" value={form.dueDate} onChange={(e) => set('dueDate', e.target.value)} /></Field>
        </div>
        {tasksQuery && (
          <Field label="Linked tasks" htmlFor="qu-task" hint="A linked task shows that it is waiting for this answer.">
            {form.taskIds.map((id) => <span key={id} className="mb-1 flex items-center gap-2 text-sm" style={{ color: 'var(--text-1)' }}><span className="min-w-0 flex-1 break-words">{title(id)}</span><Button size="sm" variant="ghost" onClick={() => set('taskIds', form.taskIds.filter((x) => x !== id))}>Remove</Button></span>)}
            {form.taskIds.length < 10 && (
              <Select id="qu-task" value="" onChange={(e) => e.target.value && set('taskIds', [...form.taskIds, e.target.value])}>
                <option value="">Add a task</option>
                {[...(tasks.data || [])].filter((t) => !form.taskIds.includes(t.id)).sort((a, b) => b.number - a.number).map((t) => <option key={t.id} value={t.id}>{project.taskPrefix}-{t.number} {t.title}</option>)}
              </Select>
            )}
          </Field>
        )}
        {error && <p role="alert" className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>{error}</p>}
        <Button type="submit" size="lg" full disabled={busy || !form.text.trim() || (question && !changed.length)}>{busy ? 'Saving…' : 'Save question'}</Button>
      </form>
    </Sheet>
  )
}

export default function QuestionsTab({ project, me, isSuper, uid, people, nameOf }) {
  const [search, setSearch] = useState('')
  const [shelf, setShelf] = useState('open') // open | all | trash
  const [sheet, setSheet] = useState(null)
  const all = isSuper || me?.perms?.questions?.scope === 'all'
  const mayAsk = (isSuper || can(me, 'questions', 'create')) && !project.trashed
  const mayDelete = isSuper || can(me, 'questions', 'delete')
  const live = useLive(`questions:${project.id}:${uid}:${all}:${shelf === 'trash'}`, () => query(collection(db, 'projects', project.id, 'questions'), where('trashed', '==', shelf === 'trash'), ...(all ? [] : [where('visibleTo', 'array-contains', uid)]), limit(500)))
  const allTasks = isSuper || me?.perms?.tasks?.scope === 'all'
  const tasksQuery = (isSuper || can(me, 'tasks')) && (() => query(collection(db, 'projects', project.id, 'tasks'), ...(allTasks ? [] : [where('visibleTo', 'array-contains', uid)]), where('trashed', '==', false), where('open', '==', true), limit(300)))

  const words = search.trim().toLowerCase()
  const found = useMemo(() => (live.data || []).filter((q) => !q.purging && (!words || `${q.text} ${q.why} ${q.answer}`.toLowerCase().includes(words))).sort(byNeed), [live.data, words])
  // Someone searching wants old answers too.
  const rows = shelf === 'open' && !words ? found.filter((q) => q.status === 'open') : found
  const answered = found.filter((q) => q.status !== 'open').length

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        {mayAsk && <Button onClick={() => setSheet('new')}><Plus className="h-4 w-4" /> Ask a question</Button>}
        <Input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search questions and answers" aria-label="Search questions" style={{ width: 'auto', flex: '1 1 180px', maxWidth: 300, minHeight: 44 }} />
        {shelf !== 'trash' && !words && answered > 0 && <Button size="sm" variant="ghost" aria-pressed={shelf === 'all'} onClick={() => setShelf(shelf === 'all' ? 'open' : 'all')}>{shelf === 'all' ? 'Hide answered' : `Show answered (${answered})`}</Button>}
        {mayDelete && <Button size="sm" variant="ghost" onClick={() => setShelf(shelf === 'trash' ? 'open' : 'trash')}>{shelf === 'trash' ? 'Leave trash' : 'Trash'}</Button>}
      </div>
      {live.error && <p role="alert" className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>Questions could not be loaded. Reload to try again.</p>}
      {!live.loading && !live.error && rows.length === 0 && <Card><p className="text-sm" style={{ color: 'var(--text-2)' }}>{shelf === 'trash' ? 'The trash is empty.' : words ? 'No question matches.' : answered ? 'No open questions.' : 'No questions yet. Ask here what the team or the client must decide.'}</p></Card>}
      {rows.length > 0 && <Card className="flex flex-col gap-2">{rows.map((q) => <QuestionItem key={q.id} projectId={project.id} question={q} who={{ uid, me, isSuper }} nameOf={nameOf} frozen={project.trashed} onEdit={setSheet} />)}</Card>}
      {sheet && <QuestionForm project={project} question={sheet === 'new' ? null : sheet} people={people} nameOf={nameOf} uid={uid} tasksQuery={tasksQuery || null} onClose={() => setSheet(null)} />}
    </div>
  )
}
