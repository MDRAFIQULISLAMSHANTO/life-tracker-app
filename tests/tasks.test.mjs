import assert from 'node:assert/strict'
import test from 'node:test'
import { rolePerms } from '../src/modules/people/permissions.js'
import { dueItems } from '../src/modules/alerts/dueItems.js'
import { EMPTY_TASK, abilities, byHand, checkTaskFields, firstRank, isRank, prefixOf, progressOf, projectHealth, projectProgress, rankAt, rankBetween, rankOf, refusedField, statsOf, visibleTo } from '../src/modules/tasks/model.js'

const task = (x = {}) => { const t = { ...EMPTY_TASK, status: 'todo', createdBy: 'own', dueBy: '', subtaskCount: 0, subtaskDone: 0, ...x }; return { ...t, visibleTo: visibleTo(t) } }
const as = (uid, role, perms) => ({ uid, isSuper: false, me: { role, status: 'active', perms: perms || rolePerms(role) } })
const own = { ...rolePerms('developer'), tasks: { read: true, create: true, edit: false, delete: false, scope: 'own' } }
const sum = (tasks) => tasks.map(statsOf).reduce((a, b) => Object.fromEntries(Object.keys(b).map((k) => [k, a[k] + b[k]])))

test('progress: estimates weigh, cancelled tasks do not count', () => {
  const three = [task({ status: 'done', estimateMin: 120 }), task({ status: 'done', estimateMin: 180 }), task({ estimateMin: 300 })]
  assert.equal(projectProgress(sum(three)), 50)
  assert.equal(projectProgress(sum([...three, task({ status: 'cancelled', estimateMin: 9000 })])), 50)
  assert.equal(projectProgress(sum([...three, task({ trashed: true })])), 50)
  assert.equal(projectProgress(sum([task({ status: 'done' }), task({ estimateMin: 600 })])), 50, 'one missing estimate: all count the same')
  assert.equal(projectProgress(undefined), 0)
})
test('progress of one task', () => {
  assert.equal(progressOf(task({ status: 'review' })), 90)
  assert.equal(progressOf(task({ status: 'doing', subtaskCount: 2, subtaskDone: 1, checklist: [{ id: 'a', text: 'x', done: true }, { id: 'b', text: 'y', done: false }] })), 50)
  assert.equal(progressOf(task({ status: 'doing', subtaskCount: 2, subtaskDone: 2 })), 95)
  assert.equal(progressOf(task({ status: 'doing', manualProgress: 100 })), 95)
  assert.equal(progressOf(task({ status: 'done', manualProgress: 10 })), 100)
})
test('health', () => {
  const p = (x) => ({ status: 'active', startDate: '2027-01-01', dueDate: '2027-01-11', taskStats: { n: 1, points: 50 }, ...x })
  assert.equal(projectHealth(p(), '2027-01-06').label, 'On track')
  assert.equal(projectHealth(p(), '2027-01-09').label, 'At risk')
  assert.equal(projectHealth(p({ taskStats: { n: 1, points: 50, blocked: 1 } }), '2027-01-02').label, 'At risk')
  assert.equal(projectHealth(p(), '2027-01-12').label, 'Late')
})
test('only the reviewer or an admin finishes reviewed work', () => {
  const t = task({ leadId: 'dev', reviewerId: 'rev', status: 'review' })
  const done = (who) => abilities(who, t).statuses.includes('done')
  assert.equal(done(as('dev', 'developer')), false)
  assert.equal(done(as('mgr', 'manager')), false)
  assert.equal(done(as('rev', 'developer')), true)
  assert.equal(done(as('adm', 'admin')), true)
  assert.equal(abilities(as('dev', 'developer'), task({ leadId: 'dev' })).statuses.includes('done'), true)
  assert.deepEqual(abilities(as('dev', 'developer'), task({ leadId: 'dev', reviewerId: 'rev', status: 'done' })).statuses, [])
})
test('own scope, viewers, removed people', () => {
  assert.equal(abilities(as('dev', 'developer', own), task()).see, false)
  assert.equal(abilities(as('dev', 'developer', own), task({ leadId: 'dev' })).see, true)
  const v = abilities(as('v', 'viewer'), task())
  assert.deepEqual([v.see, v.comment, v.content, v.take, v.remove, v.statuses.length], [true, false, false, false, false, 0])
  assert.equal(abilities({ uid: 'x', isSuper: false, me: { role: 'admin', status: 'removed', perms: rolePerms('admin') } }, task({ leadId: 'x' })).see, false)
  assert.equal(abilities(as('c', 'client'), task()).see, false)
})
test('fields a doer may not change', () => {
  const dev = abilities(as('dev', 'developer'), task({ leadId: 'dev', dueDate: '2027-01-01', dueBy: 'own' }))
  assert.equal(refusedField(dev, ['title', 'checklist']), null)
  assert.equal(refusedField(dev, ['title', 'dueDate']), 'dueDate')
  assert.equal(refusedField(dev, ['reviewerId']), 'reviewerId')
  assert.equal(dev.askDate, true)
})
test('field checks', () => {
  const bad = [{ title: ' ' }, { status: 'done' }, { visibleTo: ['x'] }, { links: [{ title: 'a', url: 'javascript:alert(1)' }] }, { dueDate: '2027-02-30' }, { checklist: [{ id: 'a', text: 'x', done: 1 }] }, { priority: 'toString' }, { estimateMin: NaN }, null, []]
  bad.forEach((raw) => assert.ok(checkTaskFields(raw).error, JSON.stringify(raw)))
  assert.equal(checkTaskFields({ title: ' A ' }).value.title, 'A')
  assert.equal(prefixOf('Rishanto site'), 'RS')
  assert.equal(prefixOf('ওয়েবসাইট'), 'T')
})
test('team tasks reach the due list one day early', () => {
  const t = (id, dueDate) => ({ id, title: id, dueDate, projectId: 'p', projectName: 'Site' })
  const out = dueItems({ tasks: [], teamTasks: [t('a', '2027-01-02'), t('b', '2027-01-03'), t('c', '2026-12-30')] }, '2027-01-01')
  assert.deepEqual(out.map((i) => [i.href, i.late]), [['/dashboard/projects/p/tasks/c', true], ['/dashboard/projects/p/tasks/a', false]])
})
test('order by hand: a rank always fits between its neighbours', () => {
  for (const [a, b] of [['', null], ['', '1'], ['', '01'], ['z', null], ['zz', null], ['a', 'b'], ['a', 'a1'], ['az', 'b'], [firstRank(35), firstRank(36)]]) {
    const r = rankBetween(a, b)
    assert.ok(isRank(r) && r > a && (b === null || r < b), `${a} < ${r} < ${b}`)
  }
  // The worst case: always into the same gap.
  let [low, high] = [firstRank(1), firstRank(2)]
  for (let i = 0; i < 150; i++) { const r = rankBetween(low, high); assert.ok(isRank(r) && r > low && r < high); if (i % 2) low = r; else high = r }
  for (const bad of ['', '0', 'a0', 'A', 'a b', 'a'.repeat(101), null, 5]) assert.equal(isRank(bad), false)
})
test('order by hand: random moves land where they were dropped, and new tasks come last', () => {
  let seed = 7
  const rnd = (n) => { seed = (seed * 48271) % 2147483647; return seed % n }
  let list = Array.from({ length: 12 }, (_, i) => ({ number: i + 1 }))
  for (let i = 0; i < 400; i++) {
    const [t] = list.splice(rnd(list.length), 1)
    const to = rnd(list.length + 1)
    const now = { ...t, rank: rankAt(list, to, 13) }
    const want = [...list.slice(0, to), now, ...list.slice(to)].map((x) => x.number)
    list = [...list, now].sort(byHand)
    assert.deepEqual(list.map((x) => x.number), want)
    if (now.rank.length > 60) break
  }
  assert.equal([...list, { number: 13 }].sort(byHand).at(-1).number, 13)
  // Two people used the same gap at once: equal ranks still sort, and a move past them works.
  const twins = [{ number: 1, rank: 'c' }, { number: 2, rank: 'c' }, { number: 3, rank: 'd' }]
  assert.ok(rankAt(twins, 1, 4) > 'c'); assert.equal(rankOf({ number: 1 }), firstRank(1))
})
