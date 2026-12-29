/**
 * The one way team projects are written. A route gives `projectRoute` a
 * handler; this checks the switch, the sign-in and the body, and turns
 * failures into JSON. `openProject` reads the caller's access inside the
 * transaction, so access removed a moment ago is already gone.
 */
import { adminDb, isAdminConfigured, verifyBearer } from './firebaseAdmin'
import { TEAM_ENABLED, TEAM_ID } from '../modules/project/fields'
import { can } from '../modules/people/permissions'

export class ApiError extends Error {
  constructor(status, message, extra) {
    super(message)
    this.status = status
    this.extra = extra
  }
}

export function projectRoute(handler) {
  const run = apiRoute(handler)
  return async (req, ctx) => (TEAM_ENABLED ? run(req, ctx) : Response.json({ error: 'Not found.' }, { status: 404 }))
}

/** The same, for routes that don't depend on team projects being on. */
export function apiRoute(handler) {
  return async (req, ctx) => {
    if (!isAdminConfigured()) return Response.json({ error: 'This is unavailable: the server is missing its credentials.' }, { status: 500 })
    try {
      const caller = await verifyBearer(req)
      if (!caller) throw new ApiError(401, 'Sign in first.')
      let body = {}
      if (!['GET', 'HEAD'].includes(req.method)) {
        const text = await req.text()
        if (text.length > 50000) throw new ApiError(413, 'That is too much text.')
        try { body = text ? JSON.parse(text) : {} } catch { throw new ApiError(400, 'Invalid request.') }
        if (!body || typeof body !== 'object' || Array.isArray(body)) throw new ApiError(400, 'Invalid request.')
      }
      const out = await handler({ req, params: await ctx?.params, body, caller, db: adminDb() })
      return Response.json({ ok: true, ...out }, { headers: { 'Cache-Control': 'no-store' } })
    } catch (e) {
      if (e instanceof ApiError) return Response.json({ error: e.message, ...e.extra }, { status: e.status })
      console.error('[api]', req.method, new URL(req.url).pathname, e?.message || e)
      return Response.json({ error: 'Something went wrong. Nothing was changed. Please try again.' }, { status: 500 })
    }
  }
}

export const isSuperuser = async (tx, db, uid) => (await tx.get(db.doc(`superusers/${uid}`))).exists

/**
 * Reads the project and the caller's membership inside `tx`.
 * Someone without access gets the same 404 as for a project that doesn't exist.
 */
export async function openProject(tx, db, id, caller) {
  if (!TEAM_ID.test(id || '')) throw new ApiError(404, 'Project not found.')
  const ref = db.doc(`projects/${id}`)
  const [snap, memberSnap, superSnap] = await tx.getAll(ref, ref.collection('members').doc(caller.uid), db.doc(`superusers/${caller.uid}`))
  const actor = memberSnap.exists ? { uid: caller.uid, ...memberSnap.data() } : null
  if (!snap.exists || snap.data().purging || (!superSnap.exists && actor?.status !== 'active')) throw new ApiError(404, 'Project not found.')
  return { ref, project: snap.data(), actor, isSuper: superSnap.exists }
}

export function requireAccess({ actor, isSuper }, area, action, message = 'You don’t have access to do that.') {
  if (!isSuper && !can(actor, area, action)) throw new ApiError(403, message)
}
export function requireOwner({ actor, isSuper }, message) {
  if (!isSuper && actor?.role !== 'owner') throw new ApiError(403, message)
}
export function requireVersion(current, sent) {
  if (current.version !== sent) throw new ApiError(409, 'Someone changed this while you were editing. Check the new version, then save again.', { current })
}
/** A trashed project is frozen until it is restored. */
export function requireLive(project) {
  if (project.trashed) throw new ApiError(409, 'This project is in the trash. Restore it first.')
}
