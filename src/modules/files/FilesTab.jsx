'use client'

import { useMemo, useRef, useState } from 'react'
import { collection, limit, query, where } from 'firebase/firestore'
import { Code2, FileText, Folder, Globe, Link2, Lock, Palette, Pencil, Plus, Presentation, Table2, Trash2 } from 'lucide-react'
import { useToast } from '../../context/ToastContext'
import { db } from '../../lib/firebase'
import { Badge, Button, Card, Field, Input, Select, Sheet, Textarea } from '../../components/ui'
import { can } from '../people/permissions'
import { teamApi, useLive } from '../project/client'
import { EMPTY_FILE, KIND, fileAbilities, guessKind, isBoss } from './model'

const ICON = { folder: Folder, doc: FileText, sheet: Table2, slides: Presentation, pdf: FileText, design: Palette, code: Code2, site: Globe, other: Link2 }
const KEYS = Object.keys(EMPTY_FILE)
const pick = (f) => Object.fromEntries(KEYS.map((k) => [k, f[k]]))

/** Add or edit one link. Only what I changed is sent. */
function FileForm({ projectId, file, groups, boss, onClose }) {
  const { show } = useToast()
  const [form, setForm] = useState(() => pick(file || EMPTY_FILE))
  const [base, setBase] = useState(() => ({ version: file?.version, fields: form }))
  const [typed, setTyped] = useState(!!file) // once a type is chosen by hand, a new link doesn't change it
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const keyRef = useRef(null)
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v, ...(k === 'url' && !typed ? { kind: guessKind(v.trim()) } : {}) }))
  const changed = KEYS.filter((k) => form[k] !== base.fields[k])
  const submit = async (e) => {
    e.preventDefault()
    setBusy(true); setError('')
    try {
      if (file) await teamApi('PATCH', `/projects/${projectId}/files/${file.id}`, { version: base.version, fields: Object.fromEntries(changed.map((k) => [k, form[k]])) })
      else {
        keyRef.current ||= crypto.randomUUID()
        const { adminsOnly, ...rest } = form
        await teamApi('POST', `/projects/${projectId}/files`, { fields: adminsOnly ? form : rest }, { 'Idempotency-Key': keyRef.current })
      }
      show('Link saved')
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
    <Sheet open onClose={onClose} title={file ? 'Edit link' : 'Add a link'}>
      <form onSubmit={submit} className="flex flex-col gap-3.5">
        <Field label="Link" htmlFor="fl-url" hint="Copy it from Google Drive, Figma, GitHub or any site. Never save passwords here."><Input id="fl-url" type="url" inputMode="url" value={form.url} onChange={(e) => set('url', e.target.value)} maxLength={1000} required placeholder="https://" /></Field>
        <Field label="Name" htmlFor="fl-title"><Input id="fl-title" value={form.title} onChange={(e) => set('title', e.target.value)} maxLength={160} required placeholder="Business folder" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Type" htmlFor="fl-kind"><Select id="fl-kind" value={form.kind} onChange={(e) => { setTyped(true); set('kind', e.target.value) }}>{Object.entries(KIND).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
          <Field label="Group" htmlFor="fl-group"><Input id="fl-group" list="fl-groups" value={form.group} onChange={(e) => set('group', e.target.value)} maxLength={40} placeholder="Design" /></Field>
          <datalist id="fl-groups">{groups.map((g) => <option key={g} value={g} />)}</datalist>
        </div>
        <Field label="Note" htmlFor="fl-note"><Textarea id="fl-note" value={form.note} onChange={(e) => set('note', e.target.value)} maxLength={500} rows={2} /></Field>
        {boss && (
          <label className="flex min-h-[44px] items-center gap-3 text-sm font-semibold" style={{ color: 'var(--text-1)' }}>
            <input type="checkbox" className="h-5 w-5 shrink-0" checked={form.adminsOnly} onChange={(e) => set('adminsOnly', e.target.checked)} />
            Only the owner and admins can see this link
          </label>
        )}
        <p className="text-sm" style={{ color: 'var(--text-2)' }}>Livio saves the link, not the file. Who can open the file is set in Google Drive.</p>
        {error && <p role="alert" className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>{error}</p>}
        <Button type="submit" size="lg" full disabled={busy || !form.url.trim() || !form.title.trim() || (file && !changed.length)}>{busy ? 'Saving…' : 'Save link'}</Button>
      </form>
    </Sheet>
  )
}

export default function FilesTab({ project, me, isSuper, uid, nameOf }) {
  const { show } = useToast()
  const [search, setSearch] = useState('')
  const [trash, setTrash] = useState(false)
  const [sheet, setSheet] = useState(null)
  const who = { uid, me, isSuper }
  const boss = isBoss(who)
  const all = isSuper || me?.perms?.files?.scope === 'all'
  const mayAdd = (isSuper || can(me, 'files', 'create')) && !project.trashed
  const mayDelete = isSuper || can(me, 'files', 'delete')
  // The rules refuse a list that could contain something I may not see, so the query says so.
  const live = useLive(`files:${project.id}:${uid}:${boss}:${all}:${trash}`, () => query(collection(db, 'projects', project.id, 'files'), where('trashed', '==', trash), ...(boss ? [] : [where('adminsOnly', '==', false)]), ...(all ? [] : [where('addedBy', '==', uid)]), limit(500)))

  const groups = useMemo(() => {
    const words = search.trim().toLowerCase()
    const map = new Map()
    ;(live.data || []).filter((f) => !f.purging && (!words || `${f.title} ${f.group} ${f.note} ${KIND[f.kind]}`.toLowerCase().includes(words)))
      .sort((a, b) => Number(b.kind === 'folder') - Number(a.kind === 'folder') || a.title.localeCompare(b.title))
      .forEach((f) => { const g = f.group || 'Other'; map.set(g, [...(map.get(g) || []), f]) })
    return [...map].sort(([a], [b]) => Number(a === 'Other') - Number(b === 'Other') || a.localeCompare(b))
  }, [live.data, search])

  const remove = async (f) => {
    if (!window.confirm(`Remove “${f.title}”? The file itself stays where it is. You can restore the link for 30 days.`)) return
    try { await teamApi('DELETE', `/projects/${project.id}/files/${f.id}`, { version: f.version }); show('Link moved to the trash') } catch (e) { show(e.message) }
  }
  const restore = async (f) => {
    try { await teamApi('PATCH', `/projects/${project.id}/files/${f.id}`, { version: f.version, restore: true }); show('Link restored') } catch (e) { show(e.message) }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        {mayAdd && <Button onClick={() => setSheet('new')}><Plus className="h-4 w-4" /> Add a link</Button>}
        <Input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search files" aria-label="Search files" style={{ width: 'auto', flex: '1 1 160px', maxWidth: 280, minHeight: 44 }} />
        {mayDelete && <Button size="sm" variant="ghost" onClick={() => setTrash(!trash)}>{trash ? 'Leave trash' : 'Trash'}</Button>}
      </div>
      {live.error && <p role="alert" className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>Files could not be loaded. Reload to try again.</p>}
      {!live.loading && !live.error && groups.length === 0 && <Card><p className="text-sm" style={{ color: 'var(--text-2)' }}>{trash ? 'The trash is empty.' : search ? 'No file matches.' : mayAdd ? 'No links yet. Add the project’s Drive folder first, then the files people open most.' : 'No links yet.'}</p></Card>}
      {groups.map(([name, items]) => (
        <Card key={name} as="section" className="flex flex-col gap-2">
          <h3 className="text-sm font-extrabold" style={{ color: 'var(--text-1)' }}>{name} <span style={{ color: 'var(--text-2)' }}>{items.length}</span></h3>
          <ul className="grid gap-2 lg:grid-cols-2">
            {items.map((f) => {
              const Icon = ICON[f.kind] || Link2
              const may = fileAbilities(who, f)
              return (
                <li key={f.id} className="flex min-h-[60px] items-center gap-1 rounded-xl pl-3 pr-1" style={{ background: 'var(--input-bg)' }}>
                  <a href={f.url} target="_blank" rel="noopener noreferrer" className="flex min-w-0 flex-1 items-center gap-3 py-2 hover:opacity-80">
                    <Icon className="h-5 w-5 shrink-0" style={{ color: 'var(--accent)' }} aria-hidden />
                    <span className="min-w-0">
                      <span className="block break-words text-sm font-bold" style={{ color: 'var(--text-1)' }}>{f.title}</span>
                      <span className="flex flex-wrap items-center gap-x-2 text-xs" style={{ color: 'var(--text-2)' }}>{KIND[f.kind]}{f.note && <span className="break-words">{f.note}</span>}{trash && <span>added by {nameOf(f.addedBy)}</span>}{f.adminsOnly && <Badge color="var(--warning)"><Lock className="h-3 w-3" aria-hidden /> Only admins</Badge>}</span>
                    </span>
                  </a>
                  {!project.trashed && (trash ? <Button size="sm" variant="secondary" onClick={() => restore(f)}>Restore</Button> : (
                    <>
                      {may.edit && <Button variant="ghost" style={{ padding: 0, width: 44 }} aria-label={`Edit ${f.title}`} onClick={() => setSheet(f)}><Pencil className="h-4 w-4" /></Button>}
                      {may.remove && <Button variant="ghost" style={{ padding: 0, width: 44 }} aria-label={`Remove ${f.title}`} onClick={() => remove(f)}><Trash2 className="h-4 w-4" /></Button>}
                    </>
                  ))}
                </li>
              )
            })}
          </ul>
        </Card>
      ))}
      {sheet && <FileForm projectId={project.id} file={sheet === 'new' ? null : sheet} boss={boss} groups={[...new Set((live.data || []).map((f) => f.group).filter(Boolean))]} onClose={() => setSheet(null)} />}
    </div>
  )
}
