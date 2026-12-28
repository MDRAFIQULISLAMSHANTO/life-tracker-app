/** Links to a project's files. Pure, and shared by the API and the screens. Livio never stores the files. */
import { can } from '../people/permissions.js'

export const KIND = {
  folder: 'Folder', doc: 'Document', sheet: 'Sheet', slides: 'Slides', pdf: 'PDF', design: 'Design', code: 'Code', site: 'Website', other: 'Other',
}
export const FILE_ID = /^f_[a-f0-9]{24}$/
export const FILE_LABELS = { title: 'Name', url: 'Link', kind: 'Type', group: 'Group', note: 'Note', adminsOnly: 'Only admins' }
/** What History says about an "Only admins" link, so its name stays private. */
export const PRIVATE_NAME = 'a private link'
export const EMPTY_FILE = { title: '', url: '', kind: 'other', group: '', note: '', adminsOnly: false }

/** A good first guess from the address. The person can change it. */
export function guessKind(url) {
  let u
  try { u = new URL(url) } catch { return 'other' }
  const host = u.hostname.replace(/^www\./, '')
  if (host === 'drive.google.com' && u.pathname.includes('/folders/')) return 'folder'
  if (host === 'docs.google.com') return { document: 'doc', spreadsheets: 'sheet', presentation: 'slides' }[u.pathname.split('/')[1]] || 'other'
  if (/\.pdf$/i.test(u.pathname)) return 'pdf'
  if (/(^|\.)(figma|canva|framer|mobbin|dribbble)\.com$/.test(host)) return 'design'
  if (/(^|\.)(github|gitlab|bitbucket)\.(com|org)$/.test(host)) return 'code'
  if (['drive.google.com', 'dropbox.com', 'onedrive.live.com'].includes(host)) return 'other'
  return 'site'
}

const isText = (v, max) => typeof v === 'string' && v.length <= max
function isHttps(v) {
  if (!isText(v, 1000) || /\s/.test(v)) return false
  try { const u = new URL(v); return u.protocol === 'https:' && !u.username && !u.password } catch { return false }
}
const CHECKS = {
  title: (v) => (isText(v, 160) && v.trim() ? null : 'Enter a name of up to 160 letters.'),
  url: (v) => (isHttps(typeof v === 'string' ? v.trim() : v) ? null : 'The link must start with https:// and must not contain a password.'),
  kind: (v) => (Object.hasOwn(KIND, v) ? null : 'Choose a type.'),
  group: (v) => (isText(v, 40) ? null : 'Keep the group under 40 letters.'),
  note: (v) => (isText(v, 500) ? null : 'Keep the note under 500 letters.'),
  adminsOnly: (v) => (typeof v === 'boolean' ? null : 'Invalid request.'),
}
/** Returns { value } or { error }. Unknown fields are refused, not ignored. */
export function checkFileFields(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { error: 'Invalid request.' }
  const value = {}
  for (const [key, v] of Object.entries(raw)) {
    if (!Object.hasOwn(CHECKS, key)) return { error: 'The request has a field Livio doesn’t know.' }
    const error = CHECKS[key](v)
    if (error) return { error }
    value[key] = typeof v === 'string' ? v.trim() : v
  }
  return { value }
}

export const isBoss = ({ me, isSuper }) => isSuper || (me?.status === 'active' && ['owner', 'admin'].includes(me.role))

/** @param who {{ uid: string, me: object|null, isSuper: boolean }} */
export function fileAbilities(who, f) {
  const { uid, me, isSuper } = who
  const boss = isBoss(who)
  const see = isSuper || (can(me, 'files') && (me.perms.files.scope === 'all' || f.addedBy === uid) && (!f.adminsOnly || boss))
  return { see, edit: see && (isSuper || can(me, 'files', 'edit') || (f.addedBy === uid && can(me, 'files', 'create'))), remove: see && (isSuper || can(me, 'files', 'delete')) }
}
