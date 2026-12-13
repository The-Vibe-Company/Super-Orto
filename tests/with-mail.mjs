import { spawn } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

if (process.env.BASE_URL || process.env.DATABASE_URL)
  throw Error('Le test de messagerie utilise uniquement le cabinet local isolé.')
const spool = await mkdtemp(join(tmpdir(), 'super-orto-mail-'))
try {
  const processTest = spawn(
    process.execPath,
    ['node_modules/@playwright/test/cli.js', 'test', 'team.spec.ts', 'arrival.spec.ts'],
    {
      stdio: 'inherit',
      env: {
        ...process.env,
        PORT: '3110',
        SO_DEV_PORT: '5180',
        BETTER_AUTH_URL: 'http://127.0.0.1:5180',
        NODE_OPTIONS: '--import=' + new URL('./local-mail.mjs', import.meta.url).href,
        RESEND_API_KEY: 'local-test-only',
        MAIL_FROM: 'Super Orto <tests@example.com>',
        SO_MAIL_SPOOL: spool,
      },
    },
  )
  process.exitCode = await new Promise((resolve) => processTest.on('exit', (code) => resolve(code ?? 1)))
} finally {
  await rm(spool, { recursive: true, force: true })
}
