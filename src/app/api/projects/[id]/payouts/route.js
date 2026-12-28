import { createHash } from 'crypto'
import { ApiError, openProject, projectRoute, requireLive } from '../../../../../lib/projectApi'
import { notifyGrouped } from '../../../../../modules/alerts/server'
import { recordActivity } from '../../../../../modules/history/record'
import { checkPayoutFields, mayPay, seesPayout } from '../../../../../modules/money/model'

/** Write down agreed pay or a payment: { fields: { toUid, kind, amount, currency, date, note? } }. */
export const POST = projectRoute(async ({ req, params, body, caller, db }) => {
  const key = req.headers.get('idempotency-key') || ''
  if (!/^[\w-]{8,100}$/.test(key)) throw new ApiError(400, 'Invalid request.')
  const { value, error } = checkPayoutFields(body.fields, { creating: true })
  if (error) throw new ApiError(400, error)
  const id = `pay_${createHash('sha256').update(`${params.id}:${caller.uid}:${key}`).digest('hex').slice(0, 24)}`
  return db.runTransaction(async (tx) => {
    const ctx = await openProject(tx, db, params.id, caller)
    if (!mayPay({ uid: caller.uid, me: ctx.actor, isSuper: ctx.isSuper }, 'create', value.toUid)) throw new ApiError(403, 'You can’t write down this payment.')
    requireLive(ctx.project)
    const ref = ctx.ref.collection('payouts').doc(id)
    const [old, person] = await tx.getAll(ref, ctx.ref.collection('members').doc(value.toUid))
    if (old.exists) return { id }
    // People who left can still be paid what they are owed.
    if (!person.exists) throw new ApiError(400, 'That person is not in this project.')
    const now = new Date().toISOString()
    tx.create(ref, { note: '', ...value, createdBy: caller.uid, trashed: false, deletedAt: null, version: 1, createdAt: now, updatedAt: now })
    const { name } = person.data()
    const money = `${value.currency} ${value.amount.toLocaleString('en-US')}`
    const paid = value.kind === 'paid'
    recordActivity(tx, ctx.ref, { caller, area: 'payouts', action: paid ? 'paid' : 'agreed pay for', itemType: 'payout', itemId: id, itemName: name, changes: [{ field: 'amount', before: '', after: money }] })
    const url = `/dashboard/projects/${params.id}?tab=money`
    if (seesPayout(person.data(), value.toUid, value)) notifyGrouped(tx, db, [value.toUid], { group: `pay:${params.id}`, actorId: caller.uid, title: paid ? `${caller.name} paid you ${money} for ${ctx.project.name}` : `${caller.name} set your pay for ${ctx.project.name}: ${money}`, many: `${caller.name} updated your pay in ${ctx.project.name}`, url, manyUrl: url })
    return { id }
  })
})
