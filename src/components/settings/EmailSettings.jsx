'use client'

import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { teamApi } from '../../modules/project/client'
import { TEAM_ENABLED } from '../../modules/project/fields'
import { Button, Skeleton } from '../ui'

/** Which emails Livio may send this person. */
export default function EmailSettings() {
  const { user, sendVerification, refreshUser } = useAuth()
  const uid = user?.uid
  const [state, setState] = useState(null)
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try { setState(await teamApi('GET', '/notifications/settings')); setError('') } catch (e) { setError(e.message) }
  }, [])
  useEffect(() => { if (uid) load() }, [uid, load])

  const run = async (fn) => {
    setBusy(true); setError(''); setNote('')
    try { await fn() } catch (e) { setError(e.message) }
    setBusy(false)
  }
  const toggle = (key) => run(async () => {
    const on = !state[key]
    await teamApi('PATCH', '/notifications/settings', { [key]: on, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone })
    setState((s) => ({ ...s, [key]: on }))
  })
  const option = (key, label, hint) => (
    <label className="flex min-h-[48px] cursor-pointer items-center gap-3">
      <input type="checkbox" className="h-5 w-5 shrink-0" style={{ accentColor: 'var(--accent)' }} checked={state[key]} disabled={busy} onChange={() => toggle(key)} />
      <span><span className="block text-sm font-bold" style={{ color: 'var(--text-1)' }}>{label}</span><span className="block text-xs" style={{ color: 'var(--text-2)' }}>{hint}</span></span>
    </label>
  )

  let body
  if (!state) body = !error && <Skeleton height={48} />
  else if (!state.ready) body = <p className="text-sm" style={{ color: 'var(--text-2)' }}>Email isn’t set up on this site yet. Alerts still show under the bell at the top.</p>
  else if (!user.email) body = <p className="text-sm" style={{ color: 'var(--text-2)' }}>Add your email under Profile below to get emails.</p>
  else if (!state.verified) {
    body = (
      <>
        <p className="text-sm" style={{ color: 'var(--text-2)' }}>Confirm that <strong className="break-all">{user.email}</strong> is yours to get emails.</p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" disabled={busy} onClick={() => run(async () => { const r = await sendVerification(); if (r.error) throw new Error(r.error); setNote('Sent. Open the link in the email, then come back here. Check spam too.') })}>Send confirmation email</Button>
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => run(async () => { await refreshUser(); await load() })}>I’ve confirmed it</Button>
        </div>
      </>
    )
  } else {
    body = (
      <>
        {option('daily', 'Morning summary', 'What is due or late, around 7 in the morning Bangladesh time. No email on days with nothing due.')}
        {TEAM_ENABLED && option('team', 'Shared project news', 'When someone changes your access, joins, leaves or hands over a project.')}
        <Button size="sm" variant="secondary" className="self-start" disabled={busy} onClick={() => run(async () => { await teamApi('POST', '/notifications/settings', {}); setNote(`Sent to ${user.email}. Check spam too.`) })}>Send a test email</Button>
      </>
    )
  }
  return (
    <div className="mt-6 flex flex-col gap-3">
      <h3 className="text-sm font-bold" style={{ color: 'var(--text-1)' }}>Email</h3>
      {body}
      {note && <p role="status" className="break-words text-sm" style={{ color: 'var(--text-1)' }}>{note}</p>}
      {error && <p role="alert" className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>{error}</p>}
    </div>
  )
}
