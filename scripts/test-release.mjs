// Exercise the same built web image as Railway against an isolated, temporary
// PostgreSQL database. No .env file, existing database or mail credentials used.
import { execFileSync, spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { createServer } from 'node:net'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'

if (process.env.SO_MAIL_SPOOL) throw new Error('Lancez les tests de messagerie séparément.')
const suffix = randomBytes(6).toString('hex')
const network = 'super-orto-check-' + suffix
const db = 'super-orto-db-' + suffix
const app = 'super-orto-web-' + suffix
const docker = (args, env = {}) =>
  execFileSync('docker', args, {
    encoding: 'utf8',
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'inherit'],
  }).trim()
async function portForCheck() {
  const socket = createServer()
  socket.listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const { port } = socket.address()
  socket.close()
  await once(socket, 'close')
  return port
}
async function ready(description, probe) {
  for (let i = 0; i < 100; i++) {
    try {
      if (await probe()) return
    } catch {}
    await delay(250)
  }
  throw new Error(description + ' indisponible après 25 secondes')
}

const image = docker(['build', '--quiet', '.']).split('\n').at(-1)
const password = randomBytes(36).toString('hex')
const port = await portForCheck()
const baseURL = 'http://127.0.0.1:' + port
const close = []
let stopping = false
let child
function cleanup() {
  while (close.length) {
    try {
      docker(close.pop())
    } catch {
      console.error('Nettoyage Docker à vérifier pour ' + network)
    }
  }
}
function stop() {
  if (stopping) return
  stopping = true
  child?.kill()
  cleanup()
  process.exitCode = 1
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
try {
  docker(['network', 'create', network])
  close.push(['network', 'rm', network])
  docker(
    [
      'run',
      '-d',
      '--rm',
      '--name',
      db,
      '--network',
      network,
      '--tmpfs',
      '/var/lib/postgresql:rw',
      '-e',
      'POSTGRES_DB=super_orto',
      '-e',
      'POSTGRES_PASSWORD',
      'postgres:18-alpine',
    ],
    { POSTGRES_PASSWORD: password },
  )
  close.push(['rm', '-f', db])
  await ready(
    'PostgreSQL',
    () =>
      !stopping &&
      docker([
        'exec',
        db,
        'pg_isready',
        '-h',
        '127.0.0.1',
        '-U',
        'postgres',
        '-d',
        'super_orto',
      ]).includes('accepting connections'),
  )
  if (stopping) throw new Error('Arrêt demandé')
  const local = {
    NODE_ENV: 'test',
    DATABASE_URL: 'postgresql://postgres:' + password + '@' + db + ':5432/super_orto',
    BETTER_AUTH_URL: baseURL,
    BETTER_AUTH_SECRET: randomBytes(48).toString('base64url'),
    PORT: '8080',
  }
  docker(
    [
      'run',
      '-d',
      '--rm',
      '--name',
      app,
      '--network',
      network,
      '-p',
      '127.0.0.1:' + port + ':8080',
      ...Object.keys(local).flatMap((name) => ['-e', name]),
      image,
    ],
    local,
  )
  close.push(['rm', '-f', app])
  await ready(
    'Super Orto',
    async () =>
      !stopping && (await fetch(baseURL + '/api/health', { signal: AbortSignal.timeout(900) })).ok,
  )
  if (stopping) throw new Error('Arrêt demandé')
  console.log('Image locale prête · ' + baseURL)
  child = spawn(
    process.execPath,
    ['node_modules/@playwright/test/cli.js', 'test', '--timeout=35000', ...process.argv.slice(2)],
    {
      stdio: 'inherit',
      env: { ...process.env, BASE_URL: baseURL },
    },
  )
  const [code] = await once(child, 'exit')
  process.exitCode = code ?? 1
} finally {
  cleanup()
}
