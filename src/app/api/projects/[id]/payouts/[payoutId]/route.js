import { ApiError, openProject, projectRoute, requireLive, requireVersion } from '../../../../../../lib/projectApi'
import { diff, recordActivity } from '../../../../../../modules/history/record'
import { PAYOUT_ID, checkPayoutFields, mayPay, seesPayout } from '../../../../../../modules/money/model'

/** Someone else's pay looks missing to people who only see their own. */
async function openPayout(tx, db, params, caller) {
  const ctx = await openProject(tx, db, params.id, caller)
  if (!PAYOUT_ID.test(params.payoutId || '')) throw new ApiError(404, 'Payment not found.')
  const pRef = ctx.ref.collection('payouts').doc(params.payoutId)
  const payout = (await tx.get(pRef)).data()
  const who = { uid: caller.uid, me: ctx.actor, isSuper: ctx.isSuper }
  const may = (action) => mayPay(who, action, payout.toUid)
  if (!payout || !(ctx.isSuper || seesPayout(ctx.actor, caller.uid, payout)) || (payout.trashed && !may('delete'))) throw new ApiError(404, 'Payment not found.')
  requireLive(ctx.project)
  const name = (await tx.get(ctx.ref.collection('members').doc(payout.toUid))).data()?.name || 'Someone'
  return { ...ctx, pRef, payout, may, name }
}
function save(tx, ctx, caller, patch, action, changes = []) {
  tx.update(ctx.pRef, { ...patch, version: ctx.payout.version + 1, updatedAt: new Date().toISOString() })
  recordActivity(tx, ctx.ref, { caller, area: 'payouts', action, itemType: 'payout', itemId: ctx.pRef.id, itemName: ctx.name, changes })
}
const deny = () => { throw new ApiError(403, 'You can’t change this payment.') }
const what = (p) => (p.kind === 'paid' ? 'a payment to' : 'the agreed pay of')
const worth = (p) => `${p.currency} ${p.amount.toLocaleString('en-US')}`

/** { version, fields } or { version, restore: true }. */
export const PATCH = projectRoute(async ({ params, body, caller, db }) => {
  const restoring = body.restore === true
  if (restoring === ('fields' in body)) throw new ApiError(400, 'Invalid request.')
  const { value, error } = restoring ? {} : checkPayoutFields(body.fields)
  if (error) throw new ApiError(400, error)
  return db.runTransaction(async (tx) => {
    const ctx = await openPayout(tx, db, params, caller)
    if (!ctx.may(restoring ? 'delete' : 'edit')) deny()
    requireVersion(ctx.payout, body.version)
    if (restoring) {
      if (ctx.payout.trashed) save(tx, ctx, caller, { trashed: false, deletedAt: null }, `put back ${what(ctx.payout)}`)
      return {}
    }
    if (ctx.payout.trashed) throw new ApiError(409, 'This payment was removed. Put it back first.')
    const changes = diff(ctx.payout, value)
    if (!changes.length) return { same: true }
    save(tx, ctx, caller, value, `changed ${what(ctx.payout)}`, changes)
    return {}
  })
})

/** Remove: { version }. Money records are never erased, so it can always be put back. */
export const DELETE = projectRoute(async ({ params, body, caller, db }) => db.runTransaction(async (tx) => {
  const ctx = await openPayout(tx, db, params, caller)
  if (!ctx.may('delete')) deny()
  requireVersion(ctx.payout, body.version)
  if (!ctx.payout.trashed) save(tx, ctx, caller, { trashed: true, deletedAt: new Date().toISOString() }, `removed ${what(ctx.payout)}`, [{ field: 'amount', before: worth(ctx.payout), after: 'removed' }])
  return {}
}))
