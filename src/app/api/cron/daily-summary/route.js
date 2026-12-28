/** Runs every morning (vercel.json). Private: only Vercel's scheduler can call it. */
import { handleSchedule } from '@vercel/schedules'
import { emailReady, sendEmail } from '../../../../lib/email'
import { adminDb, verifiedEmail } from '../../../../lib/firebaseAdmin'
import { forgetOldLimits } from '../../../../modules/alerts/server'
import { TEAM_ENABLED } from '../../../../modules/project/fields'
import { tellLateTasks } from '../../../../modules/alerts/lateTasks'
import { sendDailySummaries } from '../../../../modules/alerts/dailySummary'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

export const POST = handleSchedule(async () => {
  // Shown under the bell, so it doesn't wait for email to be set up.
  const late = TEAM_ENABLED ? await tellLateTasks(adminDb()).catch((e) => { console.error('[daily] late tasks:', e?.message || e); return { told: 0, failed: 1 } }) : { told: 0, failed: 0 }
  if (late.told) console.info('[daily] late tasks', late)
  const lateError = late.failed ? 'Late tasks could not be checked everywhere' : ''
  if (!emailReady()) { if (lateError) throw new Error(lateError); return }
  await forgetOldLimits(adminDb()).catch((e) => console.error('[daily] old limits kept:', e?.message || e))
  const result = await sendDailySummaries(adminDb(), { verifiedEmail, sendEmail, team: TEAM_ENABLED })
  console.info('[daily]', result)
  if (result.failed || lateError) throw new Error([lateError, result.failed && `${result.failed} email(s) could not be sent`].filter(Boolean).join('. '))
})
