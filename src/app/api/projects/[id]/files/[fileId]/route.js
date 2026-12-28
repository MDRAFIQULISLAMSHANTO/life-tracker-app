import { ApiError, openProject, projectRoute, requireLive, requireVersion } from '../../../../../../lib/projectApi'
import { FILE_ID, KIND, PRIVATE_NAME, checkFileFields, fileAbilities, isBoss } from '../../../../../../modules/files/model'
import { diff, recordActivity } from '../../../../../../modules/history/record'

/** Hidden links look like missing ones. */
async function openFile(tx, db, params, caller) {
  const ctx = await openProject(tx, db, params.id, caller)
  if (!FILE_ID.test(params.fileId || '')) throw new ApiError(404, 'Link not found.')
  const fileRef = ctx.ref.collection('files').doc(params.fileId)
  const file = (await tx.get(fileRef)).data()
  const who = { uid: caller.uid, me: ctx.actor, isSuper: ctx.isSuper }
  const may = file && !file.purging ? fileAbilities(who, file) : null
  if (!may?.see || (file.trashed && !may.remove)) throw new ApiError(404, 'Link not found.')
  requireLive(ctx.project)
  return { ...ctx, fileRef, file, may, who }
}
function save(tx, ctx, caller, patch, action, changes = []) {
  const secret = ctx.file.adminsOnly || patch.adminsOnly
  tx.update(ctx.fileRef, { ...patch, version: ctx.file.version + 1, updatedAt: new Date().toISOString() })
  recordActivity(tx, ctx.ref, { caller, area: 'files', action, itemType: 'file', itemId: ctx.fileRef.id, itemName: secret ? PRIVATE_NAME : patch.title || ctx.file.title, changes: secret ? [] : changes })
}
const shown = ({ field, before, after }) => {
  const word = (v) => (field === 'kind' ? KIND[v] : field === 'adminsOnly' ? (v ? 'Yes' : 'No') : v)
  return { field, before: word(before), after: word(after) }
}

/** Edit: { version, fields }. Bring back from the trash: { version, restore: true }. */
export const PATCH = projectRoute(async ({ params, body, caller, db }) => {
  const { value, error } = body.restore === true ? {} : checkFileFields(body.fields)
  if (error) throw new ApiError(400, error)
  return db.runTransaction(async (tx) => {
    const ctx = await openFile(tx, db, params, caller)
    requireVersion(ctx.file, body.version)
    if (body.restore === true) {
      if (!ctx.may.remove) throw new ApiError(403, 'You don’t have access to do that.')
      if (ctx.file.trashed) save(tx, ctx, caller, { trashed: false, deletedAt: null }, 'restored')
      return {}
    }
    if (ctx.file.trashed) throw new ApiError(409, 'This link is in the trash. Restore it first.')
    if (!ctx.may.edit) throw new ApiError(403, 'You can only change links you added.')
    if ('adminsOnly' in value && value.adminsOnly !== ctx.file.adminsOnly && !isBoss(ctx.who)) throw new ApiError(403, 'Only the owner or an admin can make a link private.')
    const changes = diff(ctx.file, value)
    // A link that becomes private takes its old names out of the history too.
    if (value.adminsOnly && !ctx.file.adminsOnly) {
      const old = await tx.get(ctx.ref.collection('activity').where('area', '==', 'files').where('itemId', '==', ctx.fileRef.id))
      old.docs.forEach((d) => tx.update(d.ref, { itemName: PRIVATE_NAME, changes: [] }))
    }
    if (changes.length) save(tx, ctx, caller, value, 'changed', changes.map(shown))
    return { same: !changes.length }
  })
})

/** Move to the trash: { version }. The file itself is not touched. */
export const DELETE = projectRoute(async ({ params, body, caller, db }) => db.runTransaction(async (tx) => {
  const ctx = await openFile(tx, db, params, caller)
  if (!ctx.may.remove) throw new ApiError(403, 'You don’t have access to do that.')
  requireVersion(ctx.file, body.version)
  if (ctx.file.trashed) return {}
  save(tx, ctx, caller, { trashed: true, deletedAt: new Date().toISOString() }, 'deleted')
  tx.update(ctx.ref, { hasFileTrash: true })
  return {}
}))
