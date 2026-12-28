import { ApiError, openProject, projectRoute, requireAccess, requireLive } from '../../../../../lib/projectApi'
import { sendEmail, emailReady } from '../../../../../lib/email'
import { verifiedEmail } from '../../../../../lib/firebaseAdmin'
import { safeName, takeEmailSlot } from '../../../../../modules/alerts/server'
import { recordActivity } from '../../../../../modules/history/record'
import { INVITE_DAYS, inviteRef, isInviteId, newInviteToken } from '../../../../../modules/people/invites'
import { ROLES, memberChangeError, normalizePerms, outranks, rolePerms } from '../../../../../modules/people/permissions'

const pending = (db, id) => db.collection('invites').where('projectId', '==', id).where('status', '==', 'pending')

export const GET = projectRoute(async ({ params, caller, db }) => db.runTransaction(async (tx) => {
  const ctx = await openProject(tx, db, params.id, caller)
  requireAccess(ctx, 'members', 'create')
  const snap = await tx.get(pending(db, params.id))
  const now = new Date().toISOString()
  return { invites: snap.docs.map((d) => { const i = d.data(); return { id: d.id, email: i.email, role: i.role, expiresAt: i.expiresAt, expired: i.expiresAt < now } }) }
}))

/** Invite by email. Returns the token once, for a link to copy, and says whether Livio emailed it too. */
export const POST = projectRoute(async ({ params, body, caller, db }) => {
  const email = String(body.email || '').trim().toLowerCase()
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ApiError(400, 'Enter a full email address.')
  const role = String(body.role || '')
  const perms = body.perms ? normalizePerms(body.perms) : rolePerms(role)
  const token = newInviteToken()
  const projectName = await db.runTransaction(async (tx) => {
    const ctx = await openProject(tx, db, params.id, caller)
    const denied = memberChangeError({ actor: ctx.actor, isSuper: ctx.isSuper, role, perms })
    if (denied) throw new ApiError(403, denied)
    requireLive(ctx.project)
    const [members, open] = await Promise.all([tx.get(ctx.ref.collection('members').where('email', '==', email)), tx.get(pending(db, params.id))])
    if (members.docs.some((d) => d.data().status === 'active')) throw new ApiError(409, 'That person is already in this project.')
    if (open.size >= 100) throw new ApiError(409, 'Too many open invites. Cancel some first.')
    const now = new Date()
    // One working link per person: a new invite replaces the old one.
    const replaced = open.docs.filter((d) => d.data().email === email)
    if (replaced.some((d) => outranks({ actor: ctx.actor, isSuper: ctx.isSuper, other: d.data() }))) throw new ApiError(403, 'This person already has an invite with more access than you can give.')
    replaced.forEach((d) => tx.update(d.ref, { status: 'cancelled', closedAt: now.toISOString() }))
    tx.create(inviteRef(db, token), {
      projectId: params.id, projectName: ctx.project.name, email, role, perms, status: 'pending', invitedBy: caller.uid, inviterName: caller.name,
      createdAt: now.toISOString(), expiresAt: new Date(now.getTime() + INVITE_DAYS * 86400000).toISOString(),
    })
    recordActivity(tx, ctx.ref, { caller, area: 'members', action: 'invited', itemType: 'invite', itemId: '', itemName: email, changes: [{ field: 'role', before: '', after: ROLES[role].label }] })
    return ctx.project.name
  })
  // Without a confirmed address of their own, the sender still gets the link to share.
  const mayEmail = async () => emailReady() && !!(await verifiedEmail(caller.uid)) && takeEmailSlot(db, caller.uid, email)
  const [from, project] = [safeName(caller.name, 'Someone'), safeName(projectName, 'a project')]
  const emailed = await mayEmail().catch(() => false) && await sendEmail({
    to: email, subject: `${from} invited you to ${project}`,
    intro: `${from} invited you to join “${project}” on Livio as ${ROLES[role].label}. The link works once, for this email address, for ${INVITE_DAYS} days.`,
    action: { label: 'Open the invite', path: `/invite/${token}` },
    footer: 'If you don’t know this person, you can ignore this email.',
  })
  return { token, emailed }
})

export const DELETE = projectRoute(async ({ params, body, caller, db }) => db.runTransaction(async (tx) => {
  if (!isInviteId(body.inviteId)) throw new ApiError(400, 'Invalid request.')
  const ctx = await openProject(tx, db, params.id, caller)
  requireAccess(ctx, 'members', 'create')
  const ref = db.doc(`invites/${body.inviteId}`)
  const invite = (await tx.get(ref)).data()
  if (invite?.projectId !== params.id) throw new ApiError(404, 'Invite not found.')
  if (invite.status !== 'pending') throw new ApiError(409, 'This invite was already answered or cancelled.')
  if (outranks({ actor: ctx.actor, isSuper: ctx.isSuper, other: invite })) throw new ApiError(403, 'This invite gives more access than you have, so you can’t cancel it.')
  tx.update(ref, { status: 'cancelled', closedAt: new Date().toISOString() })
  recordActivity(tx, ctx.ref, { caller, area: 'members', action: 'cancelled the invite for', itemType: 'invite', itemId: '', itemName: invite.email })
  return {}
}))
