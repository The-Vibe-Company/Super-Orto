import { spawn, execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'

if (existsSync('.env')) process.loadEnvFile('.env')
const env = { ...process.env }
if (!env.DATABASE_URL) {
  function docker(...args) {
    return execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
  }
  const database = 'super-orto-dev-db'
  const running = docker('ps', '-a', '--format', '{{.Names}}').split('\n').includes(database)
  if (!running) {
    const password = randomBytes(32).toString('hex')
    const result = spawn(
      'docker',
      [
        'run',
        '-d',
        '--name',
        database,
        '-p',
        '127.0.0.1::5432',
        '-e',
        'POSTGRES_DB=super_orto',
        '-e',
        'POSTGRES_PASSWORD',
        '-v',
        'super-orto-dev:/var/lib/postgresql',
        'postgres:18-alpine',
      ],
      { env: { ...process.env, POSTGRES_PASSWORD: password }, stdio: 'inherit' },
    )
    if ((await new Promise((resolve) => result.on('exit', resolve))) !== 0)
      throw new Error('Démarrage de PostgreSQL impossible.')
  } else docker('start', database)
  const port = docker('port', database, '5432/tcp').split(':').pop()
  env.PGPASSWORD = docker('exec', database, 'printenv', 'POSTGRES_PASSWORD')
  env.DATABASE_URL = 'postgresql://postgres@127.0.0.1:' + port + '/super_orto'
  for (let n = 0; n < 50; n++) {
    try {
      docker('exec', database, 'pg_isready', '-U', 'postgres', '-d', 'super_orto')
      break
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 200))
    }
  }
}
env.BETTER_AUTH_SECRET ||= randomBytes(48).toString('base64url')
env.BETTER_AUTH_URL ||= 'http://127.0.0.1:' + (env.SO_DEV_PORT || 5179)
env.PORT ||= '3109'
// The production SIGTERM handler drains HTTP connections. File changes in
// development must also restart while the live-event stream is open.
const api = spawn(
  process.execPath,
  ['--watch', '--watch-kill-signal=SIGINT', '--experimental-strip-types', 'server/index.ts'],
  {
    env,
    stdio: 'inherit',
  },
)
const web = spawn(
  process.execPath,
  [
    'node_modules/vite/bin/vite.js',
    '--host',
    '127.0.0.1',
    ...(env.SO_MAIL_SPOOL ? ['--bypass-lock'] : []),
  ],
  {
    stdio: 'inherit',
  },
)
function stop() {
  api.kill()
  web.kill()
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
api.on('exit', () => web.kill())
web.on('exit', () => api.kill())
