'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { useAuth } from '../../../context/AuthContext'
import { rememberInvite } from '../../../modules/people/pendingInvite'
import { ROLES } from '../../../modules/people/permissions'
import { teamApi } from '../../../modules/project/client'
import AddEmail from '../../../components/auth/AddEmail'
import Logo from '../../../components/common/Logo'
import { Button, Card, Skeleton } from '../../../components/ui'

const linkButton = 'accent-btn inline-flex min-h-[48px] items-center justify-center rounded-xl px-4 text-sm font-bold'

export default function InvitePage() {
  const { token } = useParams()
  const router = useRouter()
  const { user, loading, logout, sendVerification, refreshUser } = useAuth()
  const [invite, setInvite] = useState(null)
  const [error, setError] = useState(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [ended, setEnded] = useState(false)

  const call = useCallback(async (action) => {
    setBusy(true); setError(null); setNote('')
    try { return await teamApi('POST', '/invites/accept', { token, action }) } catch (e) { setError(e); return null } finally { setBusy(false) }
  }, [token])
  const uid = user?.uid
  useEffect(() => { if (uid) call('view').then((r) => r && setInvite(r)) }, [uid, call])

  const accept = async () => { const r = await call('accept'); if (r) router.replace(`/dashboard/projects/${r.projectId}`) }
  const decline = async () => { if (window.confirm('Decline this invite? The link stops working.') && await call('decline')) router.replace('/dashboard') }
  const verify = async () => { const r = await sendVerification(); setNote(r.error || `We sent an email to ${user.email}. Open the link in it, then come back here. Check spam too.`) }
  // Adding an address ends the login; the signed-out screen below leads back here.
  const signedOut = () => { setError(null); setEnded(true) }
  const verified = async () => { if ((await refreshUser()).signedOut) { signedOut(); return } const r = await call('view'); if (r) setInvite(r) }

  let body
  if (loading || (user && !invite && !error)) body = <div className="flex w-full flex-col gap-3" aria-label="Loading"><Skeleton height={24} width="70%" /><Skeleton /><Skeleton height={48} /></div>
  else if (!user) {
    body = (
      <>
        <h1 className="text-2xl font-extrabold" style={{ color: 'var(--text-1)' }}>You’re invited to a project</h1>
        <p className="text-sm" style={{ color: 'var(--text-2)' }}>{ended ? 'Your email is added. Log in once more to finish.' : 'Sign in with the email address this invite was sent to.'} We’ll bring you back.</p>
        <Link href="/login" onClick={() => rememberInvite(token)} className={linkButton}>Log in</Link>
        <Link href="/signup" onClick={() => rememberInvite(token)} className="inline-flex min-h-[48px] items-center justify-center text-sm font-bold" style={{ color: 'var(--accent)' }}>Create an account</Link>
      </>
    )
  } else if (invite) {
    body = (
      <>
        <h1 className="break-words text-2xl font-extrabold" style={{ color: 'var(--text-1)' }}>Join {invite.projectName}</h1>
        <p className="text-sm" style={{ color: 'var(--text-2)' }}>{invite.inviterName} invited you as <strong>{ROLES[invite.role].label}</strong>. {ROLES[invite.role].hint} Others in the project can see your name and email.</p>
        {error && <p role="alert" className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>{error.message}</p>}
        <Button size="lg" full disabled={busy} onClick={accept}>Join project</Button>
        <Button variant="ghost" full disabled={busy} onClick={decline}>Decline</Button>
      </>
    )
  } else {
    body = (
      <>
        <h1 className="text-2xl font-extrabold" style={{ color: 'var(--text-1)' }}>{error.code === 'unverified' ? 'Confirm your email' : error.code === 'no-email' ? 'Add your email' : 'This invite can’t be opened'}</h1>
        <p role="alert" className="text-sm" style={{ color: 'var(--text-1)' }}>{error.message}</p>
        {note && <p role="status" className="text-sm" style={{ color: 'var(--text-2)' }}>{note}</p>}
        {error.code === 'unverified' && <><Button size="lg" full onClick={verify}>Send confirmation email</Button><Button variant="secondary" full disabled={busy} onClick={verified}>I’ve confirmed it</Button></>}
        {error.code === 'no-email' && <AddEmail onDone={verified} onSignedOut={signedOut} />}
        {error.code === 'wrong-email' && <><p className="break-all text-sm" style={{ color: 'var(--text-2)' }}>You’re signed in as {user.email || user.phoneNumber}.</p><Button full onClick={async () => { setError(null); await logout() }}>Use another account</Button></>}
        {error.projectId && <Link href={`/dashboard/projects/${error.projectId}`} className={linkButton}>Open the project</Link>}
        {!error.status && <Button variant="secondary" full disabled={busy} onClick={verified}>Try again</Button>}
        <Link href="/dashboard" className="inline-flex min-h-[48px] items-center justify-center text-sm font-bold" style={{ color: 'var(--accent)' }}>Go to my dashboard</Link>
      </>
    )
  }
  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center gap-6 bg-light-gradient p-4 dark:bg-dark-gradient">
      <Logo height={44} />
      <Card className="flex w-full max-w-md flex-col gap-4">{body}</Card>
    </main>
  )
}
