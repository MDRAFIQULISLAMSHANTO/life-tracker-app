import assert from 'node:assert/strict'
import test from 'node:test'
import { initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { entryId, payBalances, projectCash } from '../src/modules/money/model.js'
import { PROJECT, join, newProject, person } from './helpers.mjs'

process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8080'
const db = getFirestore(initializeApp({ projectId: PROJECT }))
const get = async (path) => (await db.doc(path).get()).data()
const history = async (id) => (await db.collection(`projects/${id}/activity`).where('area', '==', 'payouts').get()).docs.map((d) => d.data())
const pay = (who, id, fields, key = crypto.randomUUID()) => who.call('POST', `/projects/${id}/payouts`, { fields: { kind: 'paid', amount: 500, currency: 'BDT', date: '2026-12-28', ...fields } }, { 'Idempotency-Key': key })
const version = async (id, p) => (await get(`projects/${id}/payouts/${p}`)).version
const change = async (who, id, p, body) => who.call('PATCH', `/projects/${id}/payouts/${p}`, { version: await version(id, p), ...body })
const remove = async (who, id, p) => who.call('DELETE', `/projects/${id}/payouts/${p}`, { version: await version(id, p) })

async function team() {
  const [own, adm, dev, mgr, out] = await Promise.all(['own', 'adm', 'dev', 'mgr', 'out'].map((n) => person(n)))
  const id = await newProject(own, { name: 'Shop' })
  await join(own, id, adm, 'admin'); await join(own, id, dev, 'developer'); await join(own, id, mgr, 'manager')
  return { own, adm, dev, mgr, out, id }
}

test('balances: per person and currency, removed ones left out, never below zero', () => {
  const p = (toUid, kind, amount, currency = 'BDT', trashed = false) => ({ toUid, kind, amount, currency, trashed })
  assert.deepEqual(payBalances([p('a', 'agreed', 100), p('a', 'paid', 30.1), p('a', 'paid', 20.2), p('a', 'paid', 9, 'USD'), p('b', 'paid', 5), p('a', 'agreed', 999, 'BDT', true)]), [
    { toUid: 'a', currency: 'BDT', agreed: 100, paid: 50.3, owed: 49.7 },
    { toUid: 'a', currency: 'USD', agreed: 0, paid: 9, owed: 0 },
    { toUid: 'b', currency: 'BDT', agreed: 0, paid: 5, owed: 0 },
  ])
})
test('project cash: counts tagged entries and invoice income once, ignores transfers and other projects', () => {
  const tx = [
    { id: '1', type: 'income', amount: 1000, projectId: 'p' }, { id: '2', type: 'income', amount: 50 },
    { id: entryId('pay_x', 'out'), type: 'expense', amount: 300, projectId: 'p' }, { id: '4', type: 'expense', amount: 20.5, projectId: 'p' },
    { id: '5', type: 'expense', amount: 9, projectId: 'q' }, { id: '6', type: 'expense', amount: 9, projectId: 'p', transferId: 't' },
  ]
  const c = projectCash('p', tx, [{ projectId: 'p', payments: [{ txId: '2' }, { txId: '1' }, { txId: null }] }])
  assert.deepEqual([c.income, c.people, c.other, c.spent, c.left], [1050, 300, 20.5, 320.5, 729.5])
})
test('pay: who may write it down, once, with history, and the person hears', async () => {
  const { own, adm, dev, mgr, out, id } = await team()
  const key = crypto.randomUUID()
  const both = await Promise.all([pay(own, id, { toUid: dev.uid, amount: 1234.567 }, key), pay(own, id, { toUid: dev.uid, amount: 1234.567 }, key)])
  assert.deepEqual(both.map((r) => r.status), [200, 200]); assert.equal(both[0].id, both[1].id)
  assert.equal((await get(`projects/${id}/payouts/${both[0].id}`)).amount, 1234.57)
  assert.equal((await history(id)).length, 1)
  assert.ok((await db.collection(`users/${dev.uid}/notifications`).get()).docs.some((d) => d.data().title.includes('paid you BDT 1,234.57')))
  assert.equal((await pay(adm, id, { toUid: dev.uid, kind: 'agreed' })).status, 200)
  assert.equal((await pay(adm, id, { toUid: adm.uid })).status, 403, 'an admin can’t set their own pay')
  assert.equal((await pay(own, id, { toUid: own.uid })).status, 200)
  for (const who of [dev, mgr]) assert.equal((await pay(who, id, { toUid: who.uid })).status, 403)
  assert.equal((await pay(out, id, { toUid: dev.uid })).status, 404)
  assert.equal((await pay(own, id, { toUid: out.uid })).status, 400)
  for (const bad of [{ amount: 0 }, { amount: -5 }, { amount: '5' }, { amount: null }, { currency: 'taka' }, { date: '2026-13-01' }, { kind: 'gift' }, { kind: 'toString' }, { createdBy: 'x' }, { trashed: true }]) assert.equal((await pay(own, id, { toUid: dev.uid, ...bad })).status, 400, JSON.stringify(bad))
})
test('pay: changing, removing and putting back', async () => {
  const { own, adm, dev, mgr, id } = await team()
  const { id: p } = await pay(own, id, { toUid: dev.uid })
  const { id: mine } = await pay(own, id, { toUid: adm.uid })
  assert.equal((await change(own, id, p, { fields: { amount: 700, note: 'bKash' } })).status, 200)
  assert.equal((await change(own, id, p, { fields: { toUid: adm.uid } })).status, 400, 'the person is fixed')
  assert.equal((await change(adm, id, mine, { fields: { amount: 9000 } })).status, 403)
  assert.equal((await remove(adm, id, mine)).status, 403)
  assert.equal((await change(dev, id, p, { fields: { amount: 9000 } })).status, 403)
  for (const who of [mgr]) assert.equal((await change(who, id, p, { fields: { amount: 1 } })).status, 404, 'other people’s pay looks missing')
  assert.equal((await own.call('PATCH', `/projects/${id}/payouts/${p}`, { version: 1, fields: { amount: 1 } })).status, 409)
  assert.equal((await remove(own, id, p)).status, 200)
  assert.equal((await change(own, id, p, { fields: { amount: 1 } })).status, 409)
  assert.equal((await change(dev, id, p, { restore: true })).status, 404)
  assert.equal((await change(own, id, p, { restore: true })).status, 200)
  const now = await get(`projects/${id}/payouts/${p}`)
  assert.deepEqual([now.amount, now.trashed, now.version], [700, false, 4])
  assert.equal((await history(id)).length, 5)
})
test('someone who left can still be paid what they are owed', async () => {
  const { own, dev, id } = await team()
  await own.call('DELETE', `/projects/${id}/members/${dev.uid}`, {})
  assert.equal((await pay(own, id, { toUid: dev.uid })).status, 200)
})
