import { emailReady, sendEmail } from '../../../../lib/email'
import { verifiedEmail } from '../../../../lib/firebaseAdmin'
import { ApiError, apiRoute } from '../../../../lib/projectApi'
import { prefsRef, takeEmailSlot } from '../../../../modules/alerts/server'

export const dynamic = 'force-dynamic'

export const GET = apiRoute(async ({ caller, db }) => {
  const [snap, email] = await Promise.all([prefsRef(db, caller.uid).get(), verifiedEmail(caller.uid)])
  const p = snap.data() || {}
  // The daily email is off until asked for; news about shared projects is on.
  return { ready: emailReady(), verified: !!email, daily: p.daily === true, team: p.team !== false }
})

/** { daily?, team?, timeZone? } */
export const PATCH = apiRoute(async ({ body, caller, db }) => {
  const change = {}
  for (const k of ['daily', 'team']) if (typeof body[k] === 'boolean') change[k] = body[k]
  if (!Object.keys(change).length) throw new ApiError(400, 'Nothing to change.')
  if (change.daily) {
    if (!(await verifiedEmail(caller.uid))) throw new ApiError(403, 'Confirm your email address first.')
    const zone = String(body.timeZone || '')
    try { new Intl.DateTimeFormat('en', { timeZone: zone }); change.timeZone = zone.slice(0, 60) || 'Asia/Dhaka' } catch { change.timeZone = 'Asia/Dhaka' }
  }
  await prefsRef(db, caller.uid).set(change, { merge: true })
  return {}
})

/** Sends a test email to the caller's own address. */
export const POST = apiRoute(async ({ caller, db }) => {
  const to = await verifiedEmail(caller.uid)
  if (!to) throw new ApiError(403, 'Confirm your email address first.')
  if (!emailReady()) throw new ApiError(503, 'Email isn’t set up on this site yet.')
  if (!(await takeEmailSlot(db, caller.uid, to, 'test'))) throw new ApiError(429, 'That is enough emails for today. Try again tomorrow.')
  if (!(await sendEmail({ to, subject: 'Livio test email', intro: 'Email from Livio works.', action: { label: 'Open Livio', path: '/dashboard' } }))) throw new ApiError(502, 'The email could not be sent. Please try again later.')
  return {}
})
