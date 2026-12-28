import { createHash } from 'crypto'
import { ApiError, projectRoute } from '../../../lib/projectApi'
import { recordActivity } from '../../../modules/history/record'
import { planCode } from '../../../modules/people/code'
import { rolePerms } from '../../../modules/people/permissions'
import { checkProjectFields, datesError } from '../../../modules/project/fields'

/** Create a project. The caller becomes its owner. */
export const POST = projectRoute(async ({ req, body, caller, db }) => {
  const key = req.headers.get('idempotency-key') || ''
  if (!/^[\w-]{8,100}$/.test(key)) throw new ApiError(400, 'Invalid request.')
  const { value, error } = checkProjectFields(body)
  if (error || !value.name) throw new ApiError(400, error || 'Enter a project name.')
  const now = new Date().toISOString()
  const project = { description: '', status: 'active', currency: 'BDT', startDate: '', dueDate: '', stage: '', priority: 'normal', update: '', ...value, updateAt: value.update ? now : null, openQuestions: 0, ownerId: caller.uid, memberIds: [caller.uid], trashed: false, deletedAt: null, version: 1, createdAt: now, updatedAt: now }
  if (datesError(project)) throw new ApiError(400, datesError(project))

  // Same person + same key = same id, so a double tap or a retry never makes two projects.
  const id = `tp_${createHash('sha256').update(`${caller.uid}:${key}`).digest('hex').slice(0, 24)}`
  const ref = db.doc(`projects/${id}`)
  await db.runTransaction(async (tx) => {
    if ((await tx.get(ref)).exists) return
    const code = (await planCode(tx, db, caller.uid))()
    tx.create(ref, project)
    tx.create(ref.collection('members').doc(caller.uid), { name: caller.name, code, email: caller.email || '', role: 'owner', perms: rolePerms('owner'), status: 'active', version: 1, joinedAt: now })
    recordActivity(tx, ref, { caller, area: 'project', action: 'created', itemType: 'project', itemId: id, itemName: project.name })
  })
  return { id }
})
