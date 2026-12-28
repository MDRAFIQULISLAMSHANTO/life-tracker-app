import { FieldValue } from 'firebase-admin/firestore'
import { ApiError, isSuperuser, projectRoute, requireLive } from '../../../../lib/projectApi'
import { verifiedEmail } from '../../../../lib/firebaseAdmin'
import { emailAlert, notify } from '../../../../modules/alerts/server'
import { recordActivity } from '../../../../modules/history/record'
import { planCode } from '../../../../modules/people/code'
import { inviteRef } from '../../../../modules/people/invites'
import { ROLES, memberChangeError } from '../../../../modules/people/permissions'

/** { token, action: 'view' | 'accept' | 'decline' }. Works only for the invited, verified email, once, before it expires. */
export const POST = projectRoute(async ({ body, caller, db }) => {
  const { token, action } = body
  if (!/^[\w-]{32}$/.test(token || '') || !['view', 'accept', 'decline'].includes(action)) throw new ApiError(404, 'This invite link is not valid.')
  // Asked of Firebase now, not read from the sign-in token, which can be an hour old.
  const email = await verifiedEmail(caller.uid)

  const { told, alert, ...result } = await db.runTransaction(async (tx) => {
    const ref = inviteRef(db, token)
    const invite = (await tx.get(ref)).data()
    if (!invite) throw new ApiError(404, 'This invite link is not valid.')
    if (!caller.email) throw new ApiError(403, 'This invite was sent to an email address, and your account has none yet. Add the address it was sent to.', { code: 'no-email' })
    if (caller.email.toLowerCase() !== invite.email) throw new ApiError(403, 'This invite is for another email address. Sign in with the address it was sent to.', { code: 'wrong-email' })
    if (email !== invite.email) throw new ApiError(403, 'Confirm your email address first.', { code: 'unverified' })
    if (invite.status === 'accepted') throw new ApiError(410, 'This invite was already used.', { projectId: invite.projectId })
    if (invite.status !== 'pending') throw new ApiError(410, 'This invite was cancelled or declined. Ask for a new one.')
    if (invite.expiresAt < new Date().toISOString()) throw new ApiError(410, 'This invite has expired. Ask for a new one.')

    const projectRef = db.doc(`projects/${invite.projectId}`)
    const memberRef = projectRef.collection('members').doc(caller.uid)
    const [projectSnap, memberSnap, inviterSnap] = await tx.getAll(projectRef, memberRef, projectRef.collection('members').doc(invite.invitedBy))
    if (!projectSnap.exists) throw new ApiError(410, 'This project no longer exists.')
    requireLive(projectSnap.data())
    if (action === 'view') return { projectName: projectSnap.data().name, inviterName: invite.inviterName, role: invite.role }

    const now = new Date().toISOString()
    const item = { caller, area: 'members', itemType: 'member', itemId: caller.uid, itemName: caller.name }
    if (action === 'decline') {
      tx.update(ref, { status: 'declined', closedAt: now })
      recordActivity(tx, projectRef, { ...item, action: 'declined the invite for', itemName: invite.email })
      const news = { title: `${caller.name} declined your invite to ${projectSnap.data().name}`, url: `/dashboard/projects/${invite.projectId}` }
      const inviterIn = inviterSnap.data()?.status === 'active' ? [invite.invitedBy] : []
      notify(tx, db, inviterIn, news)
      return { told: inviterIn, alert: news }
    }
    if (memberSnap.data()?.status === 'active') throw new ApiError(409, 'You are already in this project.', { projectId: invite.projectId })
    // The inviter must still be allowed to give this access; they may have been removed since.
    const inviter = inviterSnap.exists ? { uid: invite.invitedBy, ...inviterSnap.data() } : null
    const bySuper = await isSuperuser(tx, db, invite.invitedBy)
    if (memberChangeError({ actor: inviter, isSuper: bySuper, role: invite.role, perms: invite.perms })) throw new ApiError(410, 'This invite is no longer valid. Ask for a new one.')

    const code = (await planCode(tx, db, caller.uid))()
    tx.update(ref, { status: 'accepted', acceptedBy: caller.uid, closedAt: now })
    tx.set(memberRef, { name: caller.name, code, email: invite.email, role: invite.role, perms: invite.perms, status: 'active', version: (memberSnap.data()?.version || 0) + 1, joinedAt: now })
    tx.update(projectRef, { memberIds: FieldValue.arrayUnion(caller.uid) })
    recordActivity(tx, projectRef, { ...item, itemName: '', action: 'joined the project', changes: [{ field: 'role', before: '', after: ROLES[invite.role].label }] })
    const news = { title: `${caller.name} joined ${projectSnap.data().name}`, url: `/dashboard/projects/${invite.projectId}` }
    notify(tx, db, [invite.invitedBy], news)
    return { projectId: invite.projectId, told: [invite.invitedBy], alert: news }
  })
  if (alert) await emailAlert(db, caller.uid, told, alert)
  return result
})
