import { createHash, randomBytes } from 'crypto'

export const INVITE_DAYS = 14
export const newInviteToken = () => randomBytes(24).toString('base64url')
/** Only the hash is stored (as the document id), so reading the database never reveals a working link. */
export const inviteRef = (db, token) => db.doc(`invites/${createHash('sha256').update(token).digest('hex')}`)
export const isInviteId = (v) => /^[a-f0-9]{64}$/.test(v || '')
