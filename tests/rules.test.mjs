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
