/**
 * Runs once a day (vercel.json). A private function: the schedule trigger
 * removes its public address, so only Vercel's scheduler can call it.
 */
import { handleSchedule } from '@vercel/schedules'
import { adminDb } from '../../../../lib/firebaseAdmin'
import { purgeTasks, purgeTrash } from '../../../../modules/project/purge'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

export const POST = handleSchedule(async () => {
  const result = await purgeTrash(adminDb())
  const tasks = await purgeTasks(adminDb())
  console.info('[purge]', { projects: result, tasks })
  // Marks the run as failed in Vercel; the next day tries again.
  if (result.failed + tasks.failed) throw new Error(`${result.failed} project(s) and ${tasks.failed} task(s) could not be erased`)
})
