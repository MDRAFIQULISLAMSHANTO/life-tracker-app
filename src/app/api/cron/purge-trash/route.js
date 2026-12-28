/**
 * Runs once a day (vercel.json). A private function: the schedule trigger
 * removes its public address, so only Vercel's scheduler can call it.
 */
import { handleSchedule } from '@vercel/schedules'
import { adminDb } from '../../../../lib/firebaseAdmin'
import { purgeFiles, purgeQuestions, purgeTasks, purgeTrash } from '../../../../modules/project/purge'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

export const POST = handleSchedule(async () => {
  const db = adminDb()
  const result = { projects: await purgeTrash(db), tasks: await purgeTasks(db), files: await purgeFiles(db), questions: await purgeQuestions(db) }
  console.info('[purge]', result)
  // Marks the run as failed in Vercel; the next day tries again.
  const failed = Object.entries(result).filter(([, r]) => r.failed).map(([name, r]) => `${r.failed} ${name}`)
  if (failed.length) throw new Error(`Could not erase: ${failed.join(', ')}`)
})
