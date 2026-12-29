import assert from 'node:assert/strict'
import test from 'node:test'
import { filterTasks, groupTasks, tasksCsv, timeline } from '../src/modules/work/views.js'

const today = '2026-12-29' // a Tuesday
const task = (number, more) => ({ id: `t${number}`, number, title: `Task ${number}`, projectId: 'p', projectName: 'Shop', prefix: 'S', status: 'todo', priority: 'normal', leadId: '', assigneeIds: [], reviewerId: '', startDate: '', dueDate: '', tags: [], ...more })
const ids = (list) => list.map((t) => t.number)

test('quick views and filters', () => {
  const all = [task(1, { leadId: 'me' }), task(2, { reviewerId: 'me', priority: 'high' }), task(3, { dueDate: '2026-12-28', projectId: 'q', projectName: 'Boat' }), task(4, { status: 'done', dueDate: '2026-12-01', priority: 'urgent' }), task(5, { status: 'confirm', tags: ['Login'] })]
  const f = (o) => ids(filterTasks(all, { uid: 'me', today, ...o }))
  assert.deepEqual(f({ view: 'mine' }), [1, 2]); assert.deepEqual(f({ view: 'late' }), [3], 'finished is never late')
  assert.deepEqual(f({ view: 'undated' }), [2]); assert.deepEqual(f({ view: 'confirm' }), [5]); assert.deepEqual(f({ project: 'q' }), [3])
  assert.deepEqual(f({ person: 'nobody' }), [2, 3, 4, 5]); assert.deepEqual(f({ search: 'login' }), [5]); assert.deepEqual(f({ search: 's-2' }), [2]); assert.deepEqual(f({ search: 'boat' }), [3])
})
test('groups keep every task, in a sensible order', () => {
  const all = [task(1), task(2, { dueDate: today }), task(3, { dueDate: '2026-12-01' }), task(4, { dueDate: '2027-01-05' }), task(5, { dueDate: '2027-02-05' })]
  const by = (k) => groupTasks(all, k, { nameOf: (u) => u, today }).map((g) => [g.label, ids(g.items)])
  assert.deepEqual(by('date'), [['Late', [3]], ['Today', [2]], ['Next 7 days', [4]], ['Later', [5]], ['No date', [1]]])
  assert.deepEqual(by('person'), [['No person', [1, 2, 3, 4, 5]]])
})
test('timeline: weeks start on Monday, bars stay inside, nothing is lost silently', () => {
  const t = timeline([task(1, { startDate: '2026-12-20', dueDate: '2026-12-30' }), task(2, { dueDate: '2026-01-01' }), task(3), task(4, { startDate: '2027-01-01', dueDate: '2030-01-01' })], today)
  assert.equal(new Date(t.weeks[0]).getUTCDay(), 1); assert.deepEqual(ids(t.rows.map((r) => r.task)), [1, 4]); assert.equal(t.outside, 1)
  t.rows.forEach((r) => assert.ok(r.left >= 0 && r.width > 0 && r.left + r.width <= 100.001)); assert.ok(t.now > 0 && t.now < 100)
})
test('file export: quotes, commas and formulas are safe', () => {
  const csv = tasksCsv([task(1, { title: '=HYPERLINK("x"), a' }), task(2, { title: '-5' })], (u) => u)
  assert.ok(csv.includes('"\'=HYPERLINK(""x""), a"') && csv.includes('"\'-5"')); assert.equal(csv.split('\r\n').length, 3)
})
