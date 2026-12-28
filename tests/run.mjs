// Run by `npm run test:team`, inside the Firebase emulators. Builds a test copy
// of the app in .next-test, serves it, and runs every test against it.
import { spawn, spawnSync } from 'node:child_process'

const next = 'node_modules/next/dist/bin/next'
const env = {
  ...process.env, NEXT_DIST_DIR: '.next-test', NEXT_PUBLIC_TEAM_PROJECTS: '1', NEXT_PUBLIC_USE_EMULATORS: '1',
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'demo-livio', NEXT_PUBLIC_FIREBASE_API_KEY: 'demo', NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: 'localhost',
  // Never the real credentials, even though Next also reads .env.local.
  FIREBASE_SERVICE_ACCOUNT: '',
  // Mail goes to a catcher inside api.test.mjs, never to the real service.
  RESEND_API_KEY: 'test', EMAIL_FROM: 'Livio <test@test.dev>', EMAIL_API_URL: 'http://127.0.0.1:3199/emails',  FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080', FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
}
const build = spawnSync(process.execPath, [next, 'build'], { env, stdio: 'inherit' })
if (build.status) process.exit(build.status)
const server = spawn(process.execPath, [next, 'start', '-p', '3100'], { env, stdio: 'ignore' })
let up = false
for (let i = 0; i < 60 && !up; i++) {
  up = await fetch('http://127.0.0.1:3100/robots.txt').then((r) => r.ok, () => false)
  if (!up) await new Promise((r) => setTimeout(r, 500))
}
const tests = up ? spawnSync(process.execPath, ['--test', 'tests/permissions.test.mjs', 'tests/alerts.test.mjs', 'tests/tasks.test.mjs', 'tests/rules.test.mjs', 'tests/api.test.mjs', 'tests/tasks-api.test.mjs', 'tests/files-questions-api.test.mjs', 'tests/money.test.mjs'], { env, stdio: 'inherit' }).status : 1
server.kill()
process.exit(tests ?? 1)
