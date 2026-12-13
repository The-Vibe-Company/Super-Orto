import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'

if (!process.env.SO_MAIL_SPOOL || process.env.BETTER_AUTH_URL !== 'http://127.0.0.1:5180')
  throw new Error('Messagerie de test locale uniquement.')
const original = globalThis.fetch
globalThis.fetch = async (input, init) => {
  if (String(input) !== 'https://api.resend.com/emails') return original(input, init)
  const { to, text } = JSON.parse(init.body)
  const url = text.split(' → ')[1].split('\n')[0]
  if (
    !/^delivered\+superorto-[0-9a-f-]+@resend\.dev$/.test(to[0]) ||
    new URL(url).origin !== process.env.BETTER_AUTH_URL
  )
    throw new Error('Seules les adresses de test sont autorisées.')
  await writeFile(join(process.env.SO_MAIL_SPOOL, to[0]), url, { mode: 0o600 })
  return Response.json({ id: 'local' })
}

// Give the isolated clinic a predictable opening time to exercise time-limited arrivals at night.
if (process.argv.some((arg) => arg.endsWith('server/index.ts'))) {
  const { DateTime, Settings } = await import('luxon')
  const instant = DateTime.now()
    .setZone('Europe/Paris')
    .set({ hour: 10, minute: 0, second: 0 })
    .toMillis()
  Settings.now = () => instant
}
