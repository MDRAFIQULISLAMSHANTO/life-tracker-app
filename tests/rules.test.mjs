import { readFileSync } from 'node:fs'
import test, { after, before } from 'node:test'
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing'
import { collection, collectionGroup, deleteDoc, doc, getDoc, getDocs, limit, query, setDoc, updateDoc, where } from 'firebase/firestore'
import { rolePerms } from '../src/modules/people/permissions.js'

const P = `tp_${'a'.repeat(24)}`
const TRASH = `tp_${'b'.repeat(24)}`
let env
const as = (uid) => env.authenticatedContext(uid).firestore()
before(async () => {
  // Its own database project, so it can run beside the API tests.
  env = await initializeTestEnvironment({ projectId: 'demo-livio-rules', firestore: { host: '127.0.0.1', port: 8080, rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') } })
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore()
    const roles = { own: 'owner', adm: 'admin', dev: 'developer', view: 'viewer', cli: 'client' }
    for (const id of [P, TRASH]) {
      await setDoc(doc(db, 'projects', id), { name: 'Site', ownerId: 'own', memberIds: Object.keys(roles), trashed: id === TRASH })
      for (const [uid, role] of Object.entries(roles)) await setDoc(doc(db, 'projects', id, 'members', uid), { role, perms: rolePerms(role), status: 'active', email: '' })
    }
    await setDoc(doc(db, 'projects', P, 'members', 'gone'), { role: 'admin', perms: rolePerms('admin'), status: 'removed' })
    await setDoc(doc(db, 'projects', P, 'activity', 'h1'), { area: 'project', actorId: 'own' })
    await setDoc(doc(db, 'projects', P, 'activity', 'h2'), { area: 'members', actorId: 'dev' })
    await setDoc(doc(db, 'projects', P, 'activity', 'h3'), { area: 'invoices', actorId: 'own' })
    await setDoc(doc(db, 'projects', P, 'costs', 'c1'), { amount: 5 })
    await setDoc(doc(db, 'projects', P, 'members', 'lone'), { role: 'developer', status: 'active', perms: { ...rolePerms('developer'), tasks: { read: true, create: true, edit: false, delete: false, scope: 'own' }, files: { read: true, scope: 'own' }, questions: { read: true, scope: 'own' }, history: { read: true, scope: 'all' } } })
    for (const id of [P, TRASH]) for (const [tid, visibleTo, trashed] of [['mine', ['lone', 'dev'], false], ['other', ['dev'], false], ['bin', ['lone', 'dev'], true]]) {
      await setDoc(doc(db, 'projects', id, 'tasks', tid), { visibleTo, trashed, open: true, parentId: '' })
      await setDoc(doc(db, 'projects', id, 'tasks', tid, 'comments', 'c'), { text: 'x', createdAt: '1' })
    }
    await setDoc(doc(db, 'projects', P, 'activity', 'h4'), { area: 'tasks', itemId: 'other', actorId: 'dev' })
    for (const id of [P, TRASH]) {
      for (const [fid, addedBy, adminsOnly, trashed] of [['f1', 'own', false, false], ['f2', 'own', true, false], ['f3', 'lone', false, false], ['f4', 'own', false, true]]) await setDoc(doc(db, 'projects', id, 'files', fid), { addedBy, adminsOnly, trashed })
      for (const [qid, visibleTo, trashed] of [['q1', ['own', 'dev'], false], ['q2', ['own', 'lone'], false], ['q3', ['own'], true]]) await setDoc(doc(db, 'projects', id, 'questions', qid), { visibleTo, trashed, status: 'open' })
    }
    await setDoc(doc(db, 'projects', P, 'activity', 'h5'), { area: 'files', actorId: 'own' })
    await setDoc(doc(db, 'projects', P, 'activity', 'h6'), { area: 'questions', actorId: 'own' })
    for (const id of [P, TRASH]) for (const [pid, toUid, trashed] of [['p1', 'dev', false], ['p2', 'adm', false], ['p3', 'dev', true]]) await setDoc(doc(db, 'projects', id, 'payouts', pid), { toUid, trashed, amount: 5 })
    await setDoc(doc(db, 'projects', P, 'activity', 'h7'), { area: 'payouts', actorId: 'own' })
    await setDoc(doc(db, 'superusers', 'boss'), {})
    await setDoc(doc(db, 'invites', 'x'), { projectId: P })
    await setDoc(doc(db, 'users', 'own', 'liver', 'finance'), { payload: {} })
  })
})
after(() => env?.cleanup())

const project = (db, id = P) => doc(db, 'projects', id)
const history = (db, area, ...w) => getDocs(query(collection(db, 'projects', P, 'activity'), where('area', '==', area), ...w, limit(50)))
const mine = (db, uid) => getDocs(query(collection(db, 'projects'), where('memberIds', 'array-contains', uid), where('trashed', '==', false)))

test('outsiders, removed members and signed-out people read nothing', async () => {
  for (const db of [as('stranger'), as('gone'), env.unauthenticatedContext().firestore()]) {
    await assertFails(getDoc(project(db)))
    await assertFails(getDocs(collection(db, 'projects', P, 'members')))
    await assertFails(history(db, 'project'))
    await assertFails(getDocs(collection(db, 'projects')))
  }
  await assertFails(mine(as('stranger'), 'own'))
})
test('members see the project and list only their own projects', async () => {
  await assertSucceeds(getDoc(project(as('dev'))))
  await assertSucceeds(mine(as('dev'), 'dev'))
  await assertSucceeds(getDocs(collection(as('dev'), 'projects', P, 'members')))
  await assertFails(getDocs(collection(as('cli'), 'projects', P, 'members')))
  await assertSucceeds(getDoc(doc(as('cli'), 'projects', P, 'members', 'cli')))
  await assertFails(getDoc(doc(as('cli'), 'projects', P, 'members', 'own')))
  await assertFails(getDocs(collectionGroup(as('dev'), 'members')))
})
test('only the owner sees the trash', async () => {
  await assertFails(getDoc(project(as('dev'), TRASH)))
  await assertSucceeds(getDoc(project(as('own'), TRASH)))
  await assertSucceeds(getDocs(query(collection(as('own'), 'projects'), where('memberIds', 'array-contains', 'own'), where('ownerId', '==', 'own'), where('trashed', '==', true))))
})
test('history follows the area and the scope', async () => {
  await assertSucceeds(history(as('adm'), 'project'))
  await assertSucceeds(history(as('adm'), 'members'))
  await assertFails(history(as('dev'), 'members'))
  await assertSucceeds(history(as('dev'), 'members', where('actorId', '==', 'dev')))
  await assertFails(history(as('view'), 'project'))
  await assertFails(getDocs(collection(as('adm'), 'projects', P, 'activity')))
  await assertFails(history(as('own'), 'invoices'))
})
test('no browser can write, whatever the role', async () => {
  for (const uid of ['own', 'boss']) {
    const db = as(uid)
    await assertFails(updateDoc(project(db), { name: 'x' }))
    await assertFails(deleteDoc(project(db)))
    await assertFails(setDoc(doc(db, 'projects', 'new'), { ownerId: uid, memberIds: [uid], trashed: false }))
    await assertFails(updateDoc(doc(db, 'projects', P, 'members', 'dev'), { role: 'admin' }))
    await assertFails(deleteDoc(doc(db, 'projects', P, 'activity', 'h1')))
    await assertFails(setDoc(doc(db, 'superusers', uid), {}))
  }
})
test('superusers open every project but no personal data', async () => {
  const db = as('boss')
  await assertSucceeds(getDoc(project(db)))
  await assertSucceeds(getDocs(query(collection(db, 'projects'), where('trashed', '==', false))))
  await assertSucceeds(getDocs(collection(db, 'projects', P, 'members')))
  await assertSucceeds(history(db, 'project'))
  await assertFails(getDoc(doc(db, 'users', 'own', 'liver', 'finance')))
  await assertSucceeds(getDoc(doc(as('own'), 'users', 'own', 'liver', 'finance')))
})
test('invites, other superuser records and unbuilt areas are closed', async () => {
  await assertFails(getDoc(doc(as('own'), 'invites', 'x')))
  await assertFails(getDoc(doc(as('own'), 'emailPrefs', 'own')))
  await assertFails(getDoc(doc(as('boss'), 'users', 'own', 'notifications', 'x')))
  await assertFails(getDoc(doc(as('own'), 'superusers', 'boss')))
  await assertFails(getDocs(collection(as('own'), 'projects', P, 'costs')))
})

const tasks = (db, id = P) => collection(db, 'projects', id, 'tasks')
const live = where('trashed', '==', false)
const openTasks = [live, where('open', '==', true)]
test('tasks: everyone with access lists them, "own only" people list just theirs', async () => {
  for (const uid of ['own', 'dev', 'view', 'boss']) await assertSucceeds(getDocs(query(tasks(as(uid)), ...openTasks, limit(200))))
  for (const uid of ['cli', 'gone', 'stranger', 'lone']) await assertFails(getDocs(query(tasks(as(uid)), ...openTasks, limit(200))))
  const lone = as('lone')
  await assertSucceeds(getDocs(query(tasks(lone), where('visibleTo', 'array-contains', 'lone'), ...openTasks)))
  await assertSucceeds(getDocs(query(tasks(lone), where('visibleTo', 'array-contains', 'lone'), live, where('parentId', '==', 'x'), limit(100))))
  await assertFails(getDocs(query(tasks(lone), where('visibleTo', 'array-contains', 'dev'), ...openTasks)))
  await assertFails(getDoc(doc(tasks(lone), 'other')))
  await assertSucceeds(getDoc(doc(tasks(lone), 'mine')))
  await assertFails(getDocs(query(collectionGroup(as('dev'), 'tasks'), ...openTasks)))
})
test('comments follow their task', async () => {
  const c = (db, tid, id = P) => getDocs(query(collection(db, 'projects', id, 'tasks', tid, 'comments'), limit(50)))
  await assertSucceeds(c(as('lone'), 'mine'))
  await assertSucceeds(c(as('boss'), 'other'))
  for (const [uid, tid] of [['lone', 'other'], ['cli', 'mine'], ['gone', 'mine'], ['dev', 'bin'], ['stranger', 'mine']]) await assertFails(c(as(uid), tid))
  await assertFails(c(as('dev'), 'mine', TRASH))
})
test('deleted tasks show to those who can restore them; a deleted project shows to its owner', async () => {
  await assertSucceeds(getDocs(query(tasks(as('adm')), where('trashed', '==', true), limit(50))))
  await assertFails(getDocs(query(tasks(as('dev')), where('trashed', '==', true), limit(50))))
  await assertFails(getDocs(query(tasks(as('adm'), TRASH), ...openTasks)))
  await assertSucceeds(getDocs(query(tasks(as('own'), TRASH), ...openTasks)))
})
test('task history follows the task access, and nobody writes tasks', async () => {
  await assertSucceeds(history(as('adm'), 'tasks', where('itemId', '==', 'other')))
  await assertFails(history(as('lone'), 'tasks'))
  await assertSucceeds(history(as('lone'), 'tasks', where('actorId', '==', 'lone')))
  for (const uid of ['own', 'boss']) {
    await assertFails(updateDoc(doc(tasks(as(uid)), 'mine'), { status: 'done' }))
    await assertFails(setDoc(doc(as(uid), 'projects', P, 'tasks', 'mine', 'comments', 'n'), { text: 'x' }))
  }
})

const files = (db, id, ...w) => getDocs(query(collection(db, 'projects', id, 'files'), ...w))
const questions = (db, id, ...w) => getDocs(query(collection(db, 'projects', id, 'questions'), ...w))
const kept = where('trashed', '==', false)
const shared = where('adminsOnly', '==', false)
test('files: only-admins links and the trash stay hidden', async () => {
  await assertSucceeds(files(as('own'), P, kept)); await assertSucceeds(files(as('adm'), P, kept)); await assertSucceeds(files(as('boss'), P))
  await assertSucceeds(files(as('dev'), P, kept, shared)); await assertSucceeds(getDoc(doc(as('view'), 'projects', P, 'files', 'f1')))
  await assertFails(files(as('dev'), P, kept)); await assertFails(files(as('dev'), P, shared))
  await assertFails(getDoc(doc(as('dev'), 'projects', P, 'files', 'f2')))
  await assertFails(getDoc(doc(as('dev'), 'projects', P, 'files', 'f4')))
  await assertSucceeds(files(as('adm'), P, where('trashed', '==', true)))
  await assertSucceeds(files(as('lone'), P, kept, shared, where('addedBy', '==', 'lone'))); await assertFails(files(as('lone'), P, kept, shared))
  for (const uid of ['stranger', 'gone']) await assertFails(getDoc(doc(as(uid), 'projects', P, 'files', 'f1')))
  await assertFails(setDoc(doc(as('own'), 'projects', P, 'files', 'new'), { trashed: false }))
})
test('questions: own-only people see theirs, outsiders none', async () => {
  await assertSucceeds(questions(as('dev'), P, kept)); await assertSucceeds(questions(as('cli'), P, kept)); await assertFails(questions(as('dev'), P))
  await assertSucceeds(questions(as('lone'), P, kept, where('visibleTo', 'array-contains', 'lone'))); await assertFails(questions(as('lone'), P, kept))
  await assertFails(getDoc(doc(as('lone'), 'projects', P, 'questions', 'q1')))
  for (const uid of ['stranger', 'gone']) await assertFails(getDoc(doc(as(uid), 'projects', P, 'questions', 'q1')))
  await assertFails(updateDoc(doc(as('own'), 'projects', P, 'questions', 'q1'), { status: 'closed' }))
})
test('files and questions of a project in the trash: only the owner', async () => {
  await assertSucceeds(files(as('own'), TRASH, kept)); await assertSucceeds(questions(as('own'), TRASH, kept))
  await assertFails(files(as('dev'), TRASH, kept, shared)); await assertFails(questions(as('adm'), TRASH, kept))
})
test('history of files and questions follows their own access', async () => {
  await assertSucceeds(history(as('adm'), 'files')); await assertSucceeds(history(as('adm'), 'questions'))
  await assertFails(history(as('lone'), 'files')); await assertSucceeds(history(as('lone'), 'files', where('actorId', '==', 'lone')))
  await assertFails(history(as('dev'), 'questions')); await assertFails(history(as('view'), 'files'))
})
test('pay: people see only their own, and nobody writes from a browser', async () => {
  const pay = (db, id, ...w) => getDocs(query(collection(db, 'projects', id, 'payouts'), ...w))
  await assertSucceeds(pay(as('own'), P)); await assertSucceeds(pay(as('adm'), P)); await assertSucceeds(pay(as('boss'), P))
  await assertSucceeds(pay(as('dev'), P, kept, where('toUid', '==', 'dev')))
  await assertFails(pay(as('dev'), P, kept)); await assertFails(pay(as('dev'), P, where('toUid', '==', 'dev'))); await assertFails(pay(as('dev'), P, kept, where('toUid', '==', 'adm')))
  await assertFails(getDoc(doc(as('dev'), 'projects', P, 'payouts', 'p2'))); await assertFails(getDoc(doc(as('dev'), 'projects', P, 'payouts', 'p3')))
  for (const uid of ['view', 'cli', 'stranger', 'gone']) await assertFails(getDoc(doc(as(uid), 'projects', P, 'payouts', 'p1')))
  await assertSucceeds(pay(as('own'), TRASH)); await assertFails(pay(as('dev'), TRASH, kept, where('toUid', '==', 'dev')))
  await assertFails(updateDoc(doc(as('own'), 'projects', P, 'payouts', 'p1'), { amount: 1 }))
  await assertSucceeds(history(as('adm'), 'payouts')); await assertFails(history(as('dev'), 'payouts')); await assertFails(history(as('view'), 'payouts'))
})
