import assert from 'node:assert/strict'
import test from 'node:test'
import { can, exceeds, memberChangeError, normalizePerms, outranks, rolePerms } from '../src/modules/people/permissions.js'
import { checkProjectFields } from '../src/modules/project/fields.js'
import { MODULES, moduleFor, moduleItems } from '../src/lib/modules.js'

const member = (role, over = {}) => ({ uid: role, role, status: 'active', perms: rolePerms(role), ...over })

test('ready roles match the plan', () => {
  assert.equal(can(member('developer'), 'invoices'), false)
  assert.equal(can(member('developer'), 'client'), false)
  assert.equal(can(member('manager'), 'costs'), false)
  assert.equal(can(member('manager'), 'members', 'create'), false)
  assert.equal(rolePerms('developer').payouts.scope, 'own')
  assert.equal(rolePerms('client').phases.approve, true)
  assert.equal(can(member('viewer'), 'history'), false)
})
test('missing, unknown or odd values mean no', () => {
  const p = normalizePerms({ tasks: { edit: true }, project: { read: 'yes' }, hack: { read: true }, files: { read: true, scope: 'everything' } })
  assert.equal(p.tasks.edit, false)
  assert.equal(p.project.read, false)
  assert.equal(p.hack, undefined)
  assert.equal(p.files.scope, 'own')
  assert.equal(can({ ...member('admin'), status: 'removed' }, 'project'), false)
})
test('nobody gives access they lack, or touches the owner or an admin above them', () => {
  const lead = member('manager', { perms: { ...rolePerms('manager'), members: { read: true, create: true, edit: true, delete: false, scope: 'all' } } })
  assert.equal(exceeds(lead.perms, rolePerms('developer')), null)
  assert.match(memberChangeError({ actor: lead, role: 'developer', perms: rolePerms('admin') }), /more access/)
  assert.match(memberChangeError({ actor: member('admin'), role: 'admin', perms: rolePerms('admin') }), /Only the owner/)
  assert.match(memberChangeError({ actor: member('admin'), target: member('owner'), role: 'viewer', perms: rolePerms('viewer') }), /owner/)
  assert.match(memberChangeError({ actor: member('admin'), target: { ...member('viewer'), uid: 'admin' }, role: 'manager', perms: rolePerms('manager') }), /your own/)
  assert.equal(memberChangeError({ actor: member('owner'), role: 'admin', perms: rolePerms('admin') }), null)
  assert.match(memberChangeError({ actor: member('owner'), role: 'owner', perms: rolePerms('owner') }), /Choose a role/)
  assert.ok(memberChangeError({ actor: null, role: 'viewer', perms: rolePerms('viewer') }))
})
test('"own only" on members or project details gives nothing, never everything', () => {
  const p = normalizePerms({ members: { read: true, create: true, edit: true, delete: true, scope: 'own' }, project: { read: true, edit: true } })
  for (const area of ['members', 'project']) for (const a of ['read', 'create', 'edit', 'delete']) assert.equal(p[area][a], false)
  assert.equal(rolePerms('admin').members.delete, true)
  assert.equal(normalizePerms({ tasks: { read: true, scope: 'own' } }).tasks.read, true)
})
test('nobody touches a person who has more access than they do', () => {
  const lead = member('viewer', { perms: { ...rolePerms('viewer'), members: rolePerms('admin').members } })
  assert.equal(outranks({ actor: lead, other: member('developer') }), true)
  assert.equal(outranks({ actor: lead, other: member('viewer') }), false)
  assert.equal(outranks({ actor: member('owner'), other: member('admin') }), false)
  assert.equal(outranks({ actor: null, isSuper: true, other: member('owner') }), false)
  assert.match(memberChangeError({ actor: lead, target: member('developer'), role: 'viewer', perms: rolePerms('viewer') }), /more access than you/)
})
test('project fields refuse what they do not know', () => {
  assert.ok(checkProjectFields({ name: 'A', ownerId: 'me' }).error)
  assert.ok(checkProjectFields({ constructor: 'x' }).error)
  assert.ok(checkProjectFields({ dueDate: '2027-02-31' }).error)
  assert.equal(checkProjectFields({ name: ' A ' }).value.name, 'A')
})
test('every page belongs to one module', () => {
  const at = (p) => moduleFor(p).id
  assert.deepEqual(['/dashboard', '/dashboard/tasks', '/dashboard/settings'].map(at), ['main', 'main', 'main'])
  assert.deepEqual(['/dashboard/money', '/dashboard/ledger', '/dashboard/cards/x'].map(at), ['accounting', 'accounting', 'accounting'])
  assert.deepEqual(['/dashboard/work', '/dashboard/projects/pr_1', '/dashboard/invoices'].map(at), ['project', 'project', 'project'])
  const paths = MODULES.flatMap(moduleItems).map((i) => i.path)
  assert.equal(new Set(paths).size, paths.length)
})
