import assert from 'node:assert/strict'
import test from 'node:test'
import { initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { purgeTasks } from '../src/modules/project/purge.js'
import { projectProgress } from '../src/modules/tasks/model.js'
import { sendDailySummaries } from '../src/modules/alerts/dailySummary.js'
import { PROJECT, join, newProject, person } from './helpers.mjs'

process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8080'
const db = getFirestore(initializeApp({ projectId: PROJECT }))
const get = async (path) => (await db.doc(path).get()).data()
const history = async (id) => (await db.collection(`projects/${id}/activity`).where('area', '==', 'tasks').get()).size
const news = async (p) => (await db.collection(`users/${p.uid}/notifications`).get()).docs.map((d) => d.data())
const add = async (who, id, fields, parentId, key = crypto.randomUUID()) => who.call('POST', `/projects/${id}/tasks`, { fields: typeof fields === 'string' ? { title: fields } : fields, ...(parentId ? { parentId } : {}) }, { 'Idempotency-Key': key })
const read = (id, t) => get(`projects/${id}/tasks/${t}`)
const patch = async (who, id, t, body, version) => who.call('PATCH', `/projects/${id}/tasks/${t}`, { version: version ?? (await read(id, t)).version, ...body })
const say = (who, id, t, text, more) => who.call('POST', `/projects/${id}/tasks/${t}/comments`, { text, key: crypto.randomUUID(), ...more })
const ownOnly = { project: { read: true, scope: 'all' }, tasks: { read: true, create: true, scope: 'own' } }

/** Owner, admin, two developers and a person who only sees their own tasks. */
async function team() {
  const [a, adm, dev, rev, lone] = await Promise.all(['ana', 'adam', 'dev', 'rev', 'lone'].map((n) => person(n)))
  const id = await newProject(a, { name: 'Rishanto Site' })
  await join(a, id, adm, 'admin'); await join(a, id, dev, 'developer'); await join(a, id, rev, 'developer'); await join(a, id, lone, 'developer', ownOnly)
  return { a, adm, dev, rev, lone, id }
}

test('creating: numbered, once per key, with one history entry; wrong people and fields refused', async () => {
  const { a, dev, lone, id } = await team()
  const key = crypto.randomUUID()
  const both = await Promise.all([add(a, id, 'One', null, key), add(a, id, 'One', null, key)])
  assert.deepEqual(both.map((r) => r.status), [200, 200]); assert.equal(both[0].id, both[1].id)
  const many = await Promise.all(['Two', 'Three', 'Four'].map((t) => add(a, id, t)))
  const all = (await db.collection(`projects/${id}/tasks`).get()).docs.map((d) => d.data().number).sort()
  assert.deepEqual(all, [1, 2, 3, 4], 'no number twice, even at the same time')
  assert.equal(await history(id), 4)
  const p = await get(`projects/${id}`)
  assert.equal(p.taskPrefix, 'RS'); assert.equal(p.taskStats.n, 4)
  assert.equal(p.version, 1, 'tasks never clash with someone editing the project')
  assert.equal((await add(a, id, { title: 'x', status: 'done' })).status, 400)
  assert.equal((await add(a, id, { title: 'x', leadId: 'stranger' })).status, 400)
  assert.equal((await add(dev, id, { title: 'x', leadId: a.uid })).status, 403)
  assert.equal((await add(dev, id, { title: 'mine', leadId: dev.uid })).status, 200)
  const out = await person('out')
  assert.equal((await add(out, id, 'x')).status, 404)
  assert.equal((await patch(lone, id, many[0].id, { fields: { title: 'x' } })).status, 404, 'hidden tasks look missing')
  assert.equal((await say(lone, id, many[0].id, 'hi')).status, 404)
})
test('review: the doer cannot finish it, the reviewer can, and everyone hears once', async () => {
  const { a, dev, rev, id } = await team()
  const { id: t } = await add(a, id, { title: 'Header', leadId: dev.uid, reviewerId: rev.uid })
  assert.equal((await patch(dev, id, t, { status: 'done' })).status, 403)
  assert.equal((await patch(dev, id, t, { status: 'review' })).status, 200)
  assert.equal((await patch(rev, id, t, { status: 'changes' })).status, 400, 'needs a reason')
  assert.equal((await patch(rev, id, t, { status: 'changes', reason: 'Too big' })).status, 200)
  assert.equal((await read(id, t)).reason, 'Too big')
  assert.equal((await read(id, t)).commentCount, 1)
  await patch(dev, id, t, { status: 'review' })
  assert.equal((await patch(rev, id, t, { status: 'done' })).status, 200)
  assert.equal((await patch(dev, id, t, { status: 'doing' })).status, 403)
  const s = (await get(`projects/${id}`)).taskStats
  assert.deepEqual([s.n, s.done, s.points], [1, 1, 100])
  assert.equal(await history(id), 5, 'one entry for each change that worked')
  const forDev = (await news(dev)).map((n) => n.title)
  assert.ok(forDev.some((x) => x.includes('wants changes')) && forDev.some((x) => x.includes('finished')))
  assert.ok((await news(rev)).some((n) => n.title.includes('asks you to review')))
  assert.ok(!(await news(dev)).some((n) => n.title.startsWith('dev ')), 'no alert about your own action')
})
test('two people move the same card: one wins', async () => {
  const { a, adm, id } = await team()
  const { id: t } = await add(a, id, 'Card')
  const r = await Promise.all([patch(a, id, t, { status: 'doing' }, 1), patch(adm, id, t, { status: 'review' }, 1)])
  assert.deepEqual(r.map((x) => x.status).sort(), [200, 409])
  assert.equal(await history(id), 2)
  assert.equal((await read(id, t)).version, 2)
})
test('progress follows estimates and parts; cancelling and deleting take a task out', async () => {
  const { a, id } = await team()
  const ids = []
  for (const h of [2, 3, 5]) ids.push((await add(a, id, { title: `${h}h`, estimateMin: h * 60 })).id)
  await patch(a, id, ids[0], { status: 'done' }); await patch(a, id, ids[1], { status: 'done' })
  const pct = async () => projectProgress((await get(`projects/${id}`)).taskStats)
  assert.equal(await pct(), 50)
  const { id: extra } = await add(a, id, { title: 'extra', estimateMin: 600 })
  assert.notEqual(await pct(), 50)
  await patch(a, id, extra, { status: 'cancelled', reason: 'no' })
  assert.equal(await pct(), 50)

  const { id: part } = await add(a, id, 'part', ids[2])
  const { id: deep } = await add(a, id, 'deep', part)
  assert.equal((await add(a, id, 'too deep', deep)).status, 400)
  await add(a, id, 'part 2', ids[2])
  await patch(a, id, part, { status: 'done' })
  const parent = await read(id, ids[2])
  assert.deepEqual([parent.subtaskCount, parent.subtaskDone, parent.progress, parent.version], [2, 1, 50, 1])
  assert.equal(await pct(), 75)
  assert.equal((await a.call('DELETE', `/projects/${id}/tasks/${ids[2]}`, { version: 1 })).status, 200)
  assert.equal(await pct(), 100)
  assert.equal((await read(id, deep)).trashed, true)
  assert.equal((await patch(a, id, part, { status: 'doing' })).status, 409)
  assert.equal((await patch(a, id, part, { restore: true })).status, 409, 'its task first')
  assert.equal((await patch(a, id, ids[2], { restore: true })).status, 200)
  assert.equal((await read(id, deep)).trashed, false)
  assert.equal(await pct(), 75)
})
test('dates: the doer asks, the admin answers', async () => {
  const { a, adm, dev, id } = await team()
  const { id: t } = await add(a, id, { title: 'Logo', leadId: dev.uid, dueDate: '2027-03-01' })
  assert.equal((await patch(dev, id, t, { fields: { dueDate: '2027-04-01' } })).status, 403)
  assert.equal((await patch(dev, id, t, { fields: { description: 'ok' } })).status, 200)
  assert.equal((await patch(dev, id, t, { askDate: { to: '2027-03-09' } })).status, 400)
  assert.equal((await patch(dev, id, t, { askDate: { to: '2027-03-09', reason: 'Ill' } })).status, 200)
  assert.equal((await patch(dev, id, t, { answerDate: true })).status, 403)
  assert.equal((await patch(adm, id, t, { answerDate: true })).status, 200)
  const now = await read(id, t)
  assert.deepEqual([now.dueDate, now.firstDueDate, now.dateRequest], ['2027-03-09', '2027-03-01', null])
  assert.equal((await patch(adm, id, t, { answerDate: true })).status, 409)
})
test('taking a free task: only one person gets it', async () => {
  const { a, dev, rev, id } = await team()
  const { id: t } = await add(a, id, 'Free')
  const r = await Promise.all([patch(dev, id, t, { take: true }, 1), patch(rev, id, t, { take: true }, 1)])
  assert.deepEqual(r.map((x) => x.status).sort(), [200, 409])
  assert.equal((await patch(dev, id, t, { fields: { leadId: rev.uid } })).status, 403)
})
test('comments: mentions only for people who see the task, own edits only, sent once', async () => {
  const { a, dev, lone, id } = await team()
  const { id: t } = await add(a, id, { title: 'Talk', leadId: dev.uid })
  assert.equal((await say(a, id, t, 'hi @lone', { mentionIds: [lone.uid] })).status, 400)
  const key = crypto.randomUUID()
  await Promise.all([say(a, id, t, 'hi @dev', { mentionIds: [dev.uid], key }), say(a, id, t, 'hi @dev', { mentionIds: [dev.uid], key })])
  assert.equal((await read(id, t)).commentCount, 1)
  assert.equal((await news(dev)).filter((n) => n.title.includes('mentioned')).length, 1)
  const url = `/projects/${id}/tasks/${t}/comments`
  assert.equal((await dev.call('PATCH', url, { id: key, text: 'x' })).status, 403)
  assert.equal((await dev.call('DELETE', url, { id: key })).status, 403)
  assert.equal((await a.call('PATCH', url, { id: key, text: 'new' })).status, 200)
  assert.ok((await get(`projects/${id}/tasks/${t}/comments/${key}`)).editedAt)
  const old = (await db.collection(`projects/${id}/activity`).where('action', '==', 'edited a comment on').get()).docs[0].data()
  assert.equal(old.changes[0].before, 'hi @dev')
  assert.equal((await a.call('DELETE', url, { id: key })).status, 200)
  assert.equal((await get(`projects/${id}/tasks/${t}/comments/${key}`)).text, '')
  assert.equal((await read(id, t)).commentCount, 0)
})
test('leaving: open tasks move, reviews fall to the owner, finished ones stay', async () => {
  const { a, dev, rev, id } = await team()
  const lead = (await add(a, id, { title: 'lead', leadId: dev.uid, assigneeIds: [rev.uid] })).id
  const done = (await add(a, id, { title: 'done', leadId: dev.uid })).id
  await patch(dev, id, done, { status: 'done' })
  const checked = (await add(a, id, { title: 'checked', leadId: rev.uid, reviewerId: dev.uid })).id
  assert.equal((await a.call('DELETE', `/projects/${id}/members/${dev.uid}`, { toUid: 'stranger' })).status, 404)
  assert.equal((await a.call('DELETE', `/projects/${id}/members/${dev.uid}`, { toUid: rev.uid })).status, 200)
  assert.deepEqual([(await read(id, lead)).leadId, (await read(id, lead)).assigneeIds], [rev.uid, []])
  assert.equal((await read(id, done)).leadId, dev.uid)
  assert.equal((await read(id, checked)).reviewerId, rev.uid)
  assert.ok(!(await read(id, lead)).visibleTo.includes(dev.uid))
  assert.equal((await patch(a, id, lead, { fields: { leadId: dev.uid } })).status, 400, 'can’t be picked any more')
  // Losing access to tasks does the same, and a review without a new person goes to the owner.
  await a.call('PATCH', `/projects/${id}/members/${rev.uid}`, { version: 1, role: 'client' })
  assert.equal((await read(id, lead)).leadId, '')
  assert.equal((await read(id, checked)).reviewerId, a.uid)
})
test('many tasks given out at once make one alert; the morning email includes team tasks', async () => {
  const { a, dev, id } = await team()
  for (const n of [1, 2, 3]) await add(a, id, { title: `t${n}`, leadId: dev.uid, dueDate: '2027-01-02' })
  const given = (await news(dev)).filter((n) => n.many?.includes('gave you tasks'))
  // Two when the test runs across a five-minute border.
  assert.ok(given.length <= 2); assert.equal(given.reduce((s, n) => s + n.count, 0), 3)
  await db.doc(`emailPrefs/${dev.uid}`).set({ daily: true, timeZone: 'UTC' })
  const mails = []
  await sendDailySummaries(db, { verifiedEmail: async (u) => (u === dev.uid ? dev.email : null), sendEmail: async (m) => { mails.push(m); return true }, team: true, now: new Date('2027-01-01T05:00:00Z') })
  await db.doc(`emailPrefs/${dev.uid}`).delete()
  assert.equal(mails.find((m) => m.to === dev.email).items.length, 3)
})
test('the trash is emptied after 30 days, comments too', async () => {
  const { a, id } = await team()
  const [old, fresh] = [(await add(a, id, 'old')).id, (await add(a, id, 'fresh')).id]
  await say(a, id, old, 'bye')
  for (const t of [old, fresh]) await a.call('DELETE', `/projects/${id}/tasks/${t}`, { version: (await read(id, t)).version })
  await db.doc(`projects/${id}/tasks/${old}`).update({ deletedAt: '2020-01-01T00:00:00.000Z' })
  await purgeTasks(db)
  assert.equal(await read(id, old), undefined)
  assert.equal((await db.collection(`projects/${id}/tasks/${old}/comments`).get()).size, 0)
  assert.ok(await read(id, fresh))
})
