import { createHash } from 'crypto'
import { ApiError, openProject, projectRoute, requireAccess, requireLive } from '../../../../../lib/projectApi'
import { EMPTY_FILE, PRIVATE_NAME, checkFileFields, guessKind, isBoss } from '../../../../../modules/files/model'
import { recordActivity } from '../../../../../modules/history/record'

/** Save a link: { fields }. A name and an https link are needed. */
export const POST = projectRoute(async ({ req, params, body, caller, db }) => {
  const key = req.headers.get('idempotency-key') || ''
  if (!/^[\w-]{8,100}$/.test(key)) throw new ApiError(400, 'Invalid request.')
  const { value, error } = checkFileFields(body.fields)
  if (error || !value.title || !value.url) throw new ApiError(400, error || 'Enter a name and a link.')
  // Same person + same key = same id, so a double tap never saves it twice.
  const id = `f_${createHash('sha256').update(`${params.id}:${caller.uid}:${key}`).digest('hex').slice(0, 24)}`
  return db.runTransaction(async (tx) => {
    const ctx = await openProject(tx, db, params.id, caller)
    requireAccess(ctx, 'files', 'create')
    requireLive(ctx.project)
    if (value.adminsOnly && !isBoss({ me: ctx.actor, isSuper: ctx.isSuper })) throw new ApiError(403, 'Only the owner or an admin can make a link private.')
    const ref = ctx.ref.collection('files').doc(id)
    if ((await tx.get(ref)).exists) return { id }
    const now = new Date().toISOString()
    const file = { ...EMPTY_FILE, kind: guessKind(value.url), ...value, addedBy: caller.uid, trashed: false, deletedAt: null, version: 1, createdAt: now, updatedAt: now }
    tx.create(ref, file)
    recordActivity(tx, ctx.ref, { caller, area: 'files', action: 'added', itemType: 'file', itemId: id, itemName: file.adminsOnly ? PRIVATE_NAME : file.title })
    return { id }
  })
})
