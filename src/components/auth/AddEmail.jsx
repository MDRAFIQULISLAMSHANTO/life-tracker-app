'use client'

import { useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { Button, Field, Input } from '../ui'

/** Adds an email address to an account that was made with a phone number. */
export default function AddEmail({ onDone, onSignedOut }) {
  const { user, addEmail, refreshUser } = useAuth()
  const [email, setEmail] = useState('')
  const [sentTo, setSentTo] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const send = async (e) => {
    e?.preventDefault()
    setBusy(true); setError('')
    const address = email.trim()
    const r = await addEmail(address)
    if (r.error) setError(r.error)
    else setSentTo(address)
    setBusy(false)
  }
  const check = async () => {
    setBusy(true); setError('')
    const { signedOut } = await refreshUser()
    setBusy(false)
    if (signedOut) onSignedOut?.()
    else if (user?.email) onDone?.()
    else setError('Not confirmed yet. Open the link in the email first.')
  }
  const alert = error && <p role="alert" className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>{error}</p>

  if (sentTo) {
    return (
      <div className="flex flex-col gap-3">
        <p role="status" className="text-sm" style={{ color: 'var(--text-1)' }}>We sent an email to <strong className="break-all">{sentTo}</strong>. Open the link in it, then come back here. Check spam too. You may need to log in with your phone once more afterwards.</p>
        {alert}
        <Button full disabled={busy} onClick={check}>I’ve opened the link</Button>
        <Button variant="ghost" full disabled={busy} onClick={() => { setSentTo(''); setError('') }}>Use another address</Button>
      </div>
    )
  }
  return (
    <form onSubmit={send} className="flex flex-col gap-3">
      <Field label="Email" htmlFor="add-email" hint="You can still log in with your phone."><Input id="add-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>
      {alert}
      <Button type="submit" full disabled={busy}>{busy ? 'Sending…' : 'Send confirmation email'}</Button>
    </form>
  )
}
