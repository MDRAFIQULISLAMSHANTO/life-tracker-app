/** Runs every morning (vercel.json). Private: only Vercel's scheduler can call it. */
import { handleSchedule } from '@vercel/schedules'
import { emailReady, sendEmail } from '../../../../lib/email'
import { adminDb, verifiedEmail } from '../../../../lib/firebaseAdmin'
import { forgetOldLimits } from '../../../../modules/alerts/server'
import { TEAM_ENABLED } from '../../../../modules/project/fields'
import { sendDailySummaries } from '../../../../modules/alerts/dailySummary'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

export const POST = handleSchedule(async () => {
  if (!emailReady()) return
  await forgetOldLimits(adminDb()).catch((e) => console.error('[daily] old limits kept:', e?.message || e))
  const result = await sendDailySummaries(adminDb(), { verifiedEmail, sendEmail, team: TEAM_ENABLED })
  console.info('[daily]', result)
  if (result.failed) throw new Error(`${result.failed} email(s) could not be sent`)
})
