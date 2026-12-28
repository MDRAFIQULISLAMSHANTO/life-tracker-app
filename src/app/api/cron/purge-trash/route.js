/**
 * Runs once a day (vercel.json). A private function: the schedule trigger
 * removes its public address, so only Vercel's scheduler can call it.
 */
import { handleSchedule } from '@vercel/schedules'
import { adminDb } from '../../../../lib/firebaseAdmin'
import { purgeTrash } from '../../../../modules/project/purge'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

export const POST = handleSchedule(async () => {
  const result = await purgeTrash(adminDb())
  console.info('[purge]', result)
  // Marks the run as failed in Vercel; the next day tries again.
  if (result.failed) throw new Error(`${result.failed} project(s) could not be erased`)
})
