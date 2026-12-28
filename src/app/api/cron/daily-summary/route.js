/** Runs every morning (vercel.json). Private: only Vercel's scheduler can call it. */
import { handleSchedule } from '@vercel/schedules'
import { emailReady, sendEmail } from '../../../../lib/email'
import { adminDb, verifiedEmail } from '../../../../lib/firebaseAdmin'
import { sendDailySummaries } from '../../../../modules/alerts/dailySummary'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

export const POST = handleSchedule(async () => {
  if (!emailReady()) return
  const result = await sendDailySummaries(adminDb(), { verifiedEmail, sendEmail })
  console.info('[daily]', result)
  if (result.failed) throw new Error(`${result.failed} email(s) could not be sent`)
})
