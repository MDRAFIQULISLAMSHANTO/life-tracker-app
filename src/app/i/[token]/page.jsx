import { notFound } from 'next/navigation'
import { adminDb, isAdminConfigured } from '../../../lib/firebaseAdmin'
import InvoiceDocument from '../../../components/work/InvoiceDocument'
import PrintButton from '../../../components/work/PrintButton'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Invoice', robots: { index: false, follow: false }, referrer: 'no-referrer' }

/** What the client opens. No login; the unguessable token is the key. */
export default async function PublicInvoicePage({ params }) {
  const { token } = await params
  if (!/^[A-Za-z0-9_-]{32}$/.test(token) || !isAdminConfigured()) notFound()
  const snap = await adminDb().collection('public_invoices').doc(token).get()
  if (!snap.exists) notFound()
  const { invoice } = snap.data()
  return (
    <main className="min-h-dvh px-3 py-6 sm:py-10 print:p-0" style={{ background: 'var(--bg)' }}>
      <div className="mx-auto w-full max-w-3xl">
        <div className="mb-4 flex justify-end print:hidden"><PrintButton name={invoice.number} /></div>
        <InvoiceDocument invoice={invoice} from={invoice.from} today={new Date().toISOString().slice(0, 10)} />
      </div>
    </main>
  )
}
