'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Copy, UserPlus } from 'lucide-react'
import { useToast } from '../../context/ToastContext'
import { formatInvoiceDate } from '../../lib/invoice'
import { Badge, Button, Card, Field, Input, Select, Sheet } from '../../components/ui'
import { teamApi } from '../project/client'
import AccessFields from './AccessFields'
import { ROLES, can, outranks, rolePerms } from './permissions'

const Alert = ({ children }) => (children ? <p role="alert" className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>{children}</p> : null)

function InviteSheet({ project, allowAdmin, onClose, onDone }) {
  const [email, setEmail] = useState('')
  const [access, setAccess] = useState({ role: 'developer', perms: rolePerms('developer') })
  const [link, setLink] = useState('')
  const [emailed, setEmailed] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const { show } = useToast()
  const submit = async (e) => {
    e.preventDefault()
    setBusy(true); setError('')
    try {
      const { token, emailed: sent } = await teamApi('POST', `/projects/${project.id}/invites`, { email, ...access })
      setLink(`${window.location.origin}/invite/${token}`)
      setEmailed(sent)
      onDone()
    } catch (err) { setError(err.message) }
    setBusy(false)
  }
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); show('Link copied') } catch { setError('Copying is blocked here. Select the link and copy it.') }
  }
  return (
    <Sheet open onClose={onClose} title={link ? (emailed ? 'Invite sent' : 'Send this link') : 'Invite someone'}>
      {link ? (
        <div className="flex flex-col gap-3.5">
          <p className="text-sm" style={{ color: 'var(--text-1)' }}>{emailed ? 'We emailed this link to' : 'Send it yourself to'} <strong className="break-all">{email.trim()}</strong>. {emailed && 'You can also share it yourself. '}It works once, only for that address, for 14 days. You can’t see it again after you close this.</p>
          <Input readOnly value={link} aria-label="Invite link" onFocus={(e) => e.target.select()} />
          <Alert>{error}</Alert>
          <Button size="lg" full onClick={copy}><Copy className="h-4 w-4" /> Copy link</Button>
        </div>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-3.5">
          <Field label="Email" htmlFor="iv-email" hint="They need to sign in to Livio with this address."><Input id="iv-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>
          <AccessFields {...access} onChange={setAccess} allowAdmin={allowAdmin} />
          <Alert>{error}</Alert>
          <Button type="submit" size="lg" full disabled={busy}>{busy ? 'Creating…' : 'Create invite'}</Button>
        </form>
      )}
    </Sheet>
  )
}

function MemberSheet({ project, member, heirs, asOwner, canEdit, canRemove, onClose }) {
  const [toUid, setToUid] = useState('')
  const [access, setAccess] = useState({ role: member.role, perms: { ...rolePerms('viewer'), ...member.perms } })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const run = async (fn) => {
    setBusy(true); setError('')
    try { await fn(); onClose() } catch (err) { setError(err.message); setBusy(false) }
  }
  const url = `/projects/${project.id}/members/${member.id}`
  return (
    <Sheet open onClose={onClose} title={member.name}>
      <form className="flex flex-col gap-3.5" onSubmit={(e) => { e.preventDefault(); run(() => teamApi('PATCH', url, { ...access, version: member.version })) }}>
        <p className="break-all text-sm" style={{ color: 'var(--text-2)' }}>{member.code && `${member.code} · `}{member.email}</p>
        {canEdit && <AccessFields {...access} onChange={setAccess} allowAdmin={asOwner} />}
        <Alert>{error}</Alert>
        {canEdit && <Button type="submit" size="lg" full disabled={busy}>Save access</Button>}
        {asOwner && <Button variant="secondary" full disabled={busy} onClick={() => window.confirm(`Make ${member.name} the owner of “${project.name}”? The current owner becomes an admin and can’t undo this alone.`) && run(() => teamApi('POST', `/projects/${project.id}/transfer-ownership`, { toUid: member.id, version: project.version }))}>Make owner</Button>}
        {canRemove && heirs.length > 0 && <Field label="When removed, open tasks go to" htmlFor="mb-heir" hint="Reviews go to this person only when an admin or the owner decides. Otherwise the owner gets them."><Select id="mb-heir" value={toUid} onChange={(e) => setToUid(e.target.value)}><option value="">Nobody</option>{heirs.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select></Field>}
        {canRemove && <Button variant="danger" full disabled={busy} onClick={() => window.confirm(`Remove ${member.name}? They lose access right away.`) && run(() => teamApi('DELETE', url, { toUid }))}>Remove from project</Button>}
      </form>
    </Sheet>
  )
}

export default function PeopleTab({ project, me, isSuper, members, uid }) {
  const router = useRouter()
  const { show } = useToast()
  const [sheet, setSheet] = useState(null)
  const [invites, setInvites] = useState([])
  const [error, setError] = useState('')
  const asOwner = isSuper || me?.role === 'owner'
  const canInvite = isSuper || can(me, 'members', 'create')
  const active = (members.data || []).filter((m) => m.status === 'active')
    .sort((a, b) => Object.keys(ROLES).indexOf(a.role) - Object.keys(ROLES).indexOf(b.role) || a.name.localeCompare(b.name))

  const load = useCallback(async () => {
    if (!canInvite) return
    try { setInvites((await teamApi('GET', `/projects/${project.id}/invites`)).invites); setError('') } catch (e) { setError(e.message) }
  }, [canInvite, project.id])
  // Someone joining changes memberIds, which also means an invite was used.
  useEffect(() => { load() }, [load, project.memberIds.length])

  const cancel = async (i) => {
    try { await teamApi('DELETE', `/projects/${project.id}/invites`, { inviteId: i.id }); await load() } catch (e) { setError(e.message) }
  }
  const leave = async () => {
    if (!window.confirm(`Leave “${project.name}”? You lose access right away.`)) return
    try { await teamApi('DELETE', `/projects/${project.id}/members/${uid}`); show('You left the project'); router.replace('/dashboard/projects') } catch (e) { setError(e.message) }
  }

  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold" style={{ color: 'var(--text-1)' }}>People</h2>
          {canInvite && <Button size="sm" onClick={() => setSheet('invite')}><UserPlus className="h-4 w-4" /> Invite</Button>}
        </div>
        <Alert>{error || (members.error && 'Could not load the people in this project.')}</Alert>
        <ul className="flex flex-col gap-2">
          {active.map((m) => {
            const locked = m.role === 'owner' || m.id === uid || outranks({ actor: me, isSuper, other: m })
            const canEdit = !locked && (isSuper || can(me, 'members', 'edit'))
            const canRemove = !locked && (isSuper || can(me, 'members', 'delete'))
            return (
              <li key={m.id} className="flex min-h-[56px] items-center gap-3 rounded-xl px-3 py-2" style={{ background: 'var(--input-bg)' }}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold" style={{ color: 'var(--text-1)' }}>{m.name}{m.id === uid && ' (you)'}</span>
                  <span className="block truncate text-xs" style={{ color: 'var(--text-2)' }}>{m.code && <span className="font-bold tabular-nums">{m.code} · </span>}{m.email}</span>
                </span>
                <Badge>{ROLES[m.role]?.label}</Badge>
                {(canEdit || canRemove) && <Button size="sm" variant="ghost" onClick={() => setSheet({ member: m, canEdit, canRemove })} aria-label={`Manage ${m.name}`}>Manage</Button>}
              </li>
            )
          })}
        </ul>
        {me && me.role !== 'owner' && <Button variant="secondary" className="self-start" onClick={leave}>Leave project</Button>}
      </Card>

      {canInvite && invites.length > 0 && (
        <Card className="flex flex-col gap-3">
          <h2 className="text-lg font-extrabold" style={{ color: 'var(--text-1)' }}>Waiting to join</h2>
          <ul className="flex flex-col gap-2">
            {invites.map((i) => (
              <li key={i.id} className="flex min-h-[56px] items-center gap-3 rounded-xl px-3 py-2" style={{ background: 'var(--input-bg)' }}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold" style={{ color: 'var(--text-1)' }}>{i.email}</span>
                  <span className="block text-xs" style={{ color: i.expired ? 'var(--danger)' : 'var(--text-2)' }}>{ROLES[i.role]?.label} · {i.expired ? 'expired' : `until ${formatInvoiceDate(i.expiresAt.slice(0, 10))}`}</span>
                </span>
                <Button size="sm" variant="ghost" onClick={() => cancel(i)} aria-label={`Cancel invite for ${i.email}`}>Cancel</Button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {sheet === 'invite' && <InviteSheet project={project} allowAdmin={asOwner} onClose={() => setSheet(null)} onDone={load} />}
      {sheet?.member && <MemberSheet project={project} heirs={isSuper || (can(me, 'tasks', 'edit') && me.perms.tasks.scope === 'all') ? active.filter((m) => m.id !== sheet.member.id && can(m, 'tasks')) : []} asOwner={asOwner} {...sheet} onClose={() => setSheet(null)} />}
    </div>
  )
}
