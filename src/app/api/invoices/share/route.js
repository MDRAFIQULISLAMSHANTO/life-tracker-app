/**
 * Client-facing invoice links.
 *
 * `public_invoices/{token}` holds only the snapshot a client may see. No client
 * SDK can read or write that collection (firestore.rules deny it by default):
 * it is written here for the signed-in owner and read by /i/[token] on the server.
 */
import { randomBytes } from 'crypto'
import { adminDb, isAdminConfigured, verifyBearer } from '../../../../lib/firebaseAdmin'
import { invoiceTotals, publicSnapshot } from '../../../../lib/invoice'

const TOKEN = /^[A-Za-z0-9_-]{32}$/
const err = (error, status) => Response.json({ error }, { status })

async function open(req, token) {
  if (!isAdminConfigured()) return { error: err('Client links are unavailable: the server is missing its credentials.', 500) }
  const caller = await verifyBearer(req)
  if (!caller) return { error: err('Sign in first.', 401) }
  if (!token) return { caller }
  if (!TOKEN.test(token)) return { error: err('Invalid link.', 400) }
  const ref = adminDb().collection('public_invoices').doc(token)
  const snap = await ref.get()
  if (snap.exists && snap.data().userId !== caller.uid) return { error: err('Not allowed.', 403) }
  return { caller, ref }
}

export async function POST(req) {
  const body = await req.json().catch(() => null)
  if (!body?.invoice) return err('Invalid request.', 400)
  try {
    const { error, caller, ref } = await open(req, body.token)
    if (error) return error
    const invoice = publicSnapshot(body.invoice, body.profile, new Date().toISOString().slice(0, 10))
    if (!invoice.number || invoiceTotals(invoice).total <= 0) return err('The invoice is incomplete.', 400)
    const updatedAt = new Date().toISOString()
    if (ref) {
      // update(), never set(): it fails on a missing document, so a link that was
      // turned off (even a moment ago, on another device) can't come back.
      await ref.update({ invoice, updatedAt })
      return Response.json({ ok: true, token: ref.id })
    }
    const created = adminDb().collection('public_invoices').doc(randomBytes(24).toString('base64url'))
    await created.set({ userId: caller.uid, invoice, updatedAt })
    return Response.json({ ok: true, token: created.id })
  } catch (e) {
    if (e?.code === 5) return err('This link was turned off. Create a new one to share the invoice again.', 410) // Firestore NOT_FOUND
    console.error('[invoices] share failed:', e?.message || e)
    return err('Could not create the link. Please try again.', 500)
  }
}

export async function DELETE(req) {
  const token = new URL(req.url).searchParams.get('token')
  if (!token) return err('Invalid link.', 400)
  try {
    const { error, ref } = await open(req, token)
    if (error) return error
    await ref.delete()
    return Response.json({ ok: true })
  } catch (e) {
    console.error('[invoices] revoke failed:', e?.message || e)
    return err('Could not turn off the link. Please try again.', 500)
  }
}
