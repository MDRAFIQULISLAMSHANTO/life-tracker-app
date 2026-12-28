// Everything here talks to the local emulators only.
export const BASE = process.env.TEST_BASE || 'http://127.0.0.1:3100'
const AUTH = 'http://127.0.0.1:9099'
export const PROJECT = 'demo-livio'
const json = { 'Content-Type': 'application/json' }
const owner = { Authorization: 'Bearer owner' }

/** A new signed-in person. Names are unique, so test files can run at the same time. */
export async function person(name, { verified = true, email } = {}) {
  const address = email || `${name}-${crypto.randomUUID().slice(0, 8)}@test.dev`
  const password = 'secret-123'
  const { localId: uid } = await (await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts`, {
    method: 'POST', headers: { ...json, ...owner }, body: JSON.stringify({ email: address, password, displayName: name, emailVerified: verified }),
  })).json()
  const { idToken } = await (await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo`, {
    method: 'POST', headers: json, body: JSON.stringify({ email: address, password, returnSecureToken: true }),
  })).json()
  if (!uid || !idToken) throw new Error('Could not create a test user')
  const call = async (method, path, body, headers) => {
    const res = await fetch(`${BASE}/api${path}`, { method, headers: { ...json, Authorization: `Bearer ${idToken}`, ...headers }, body: body ? JSON.stringify(body) : undefined })
    return { status: res.status, ...(await res.json().catch(() => ({}))) }
  }
  return { uid, email: address, name, password, call }
}
export async function verify(uid) {
  await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts:update`, { method: 'POST', headers: { ...json, ...owner }, body: JSON.stringify({ localId: uid, emailVerified: true }) })
}
export const newProject = async (who, fields = { name: 'Site' }) => (await who.call('POST', '/projects', fields, { 'Idempotency-Key': crypto.randomUUID() })).id
export async function join(owner_, id, who, role, perms) {
  const { token, error } = await owner_.call('POST', `/projects/${id}/invites`, { email: who.email, role, ...(perms ? { perms } : {}) })
  if (!token) throw new Error(error)
  const r = await who.call('POST', '/invites/accept', { token, action: 'accept' })
  if (r.status !== 200) throw new Error(r.error)
}
