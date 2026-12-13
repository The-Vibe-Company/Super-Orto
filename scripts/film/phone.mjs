// Take two textures of the actual family portal. This never opens an existing account.
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { now } from '../../shared/dates.ts'
import sharp from 'sharp'
const baseURL = 'http://127.0.0.1:5179'
const web = await chromium.launch(
  existsSync('/usr/bin/chromium') ? { executablePath: '/usr/bin/chromium' } : {},
)
const headers = { origin: baseURL }
const desk = await web.newContext({ baseURL, extraHTTPHeaders: headers })
const api = desk.request
const dir = 'tmp/film'
await mkdir(dir, { recursive: true })
try {
  const session = await api.post('/api/auth/sign-in/anonymous', { data: {} })
  if (!session.ok()) throw Error('Démo locale requise')
  const me = await (await api.get('/api/me')).json()
  if (!me.user.demoUntil || me.clinics.length !== 1 || me.clinics[0].name !== 'Cabinet Azur')
    throw Error('Cabinet inconnu')
  const clinic = '/api/clinics/' + me.clinics[0].id
  const patients = await (await api.get(clinic + '/patients')).json()
  if (patients.length !== 16 || !patients.every((p) => p.isExample)) throw Error('Exemples manquants')
  const [a, b] = ['Zoé', 'Jade'].map((first) =>
    patients.find((p) => p.lastName === 'Martin' && p.firstName === first),
  )
  const day = now().plus({ days: 1 })
  const date = day.plus({ days: day.weekday === 6 ? 2 : day.weekday === 7 ? 1 : 0 }).toISODate()
  const added = await api.post(clinic + '/visits', {
    data: { slot: { patientId: a.id, kind: 'Contrôle', minute: 1035, length: 20, chair: 1, day: date } },
  })
  if (!added.ok()) throw Error('Visite indisponible')
  const r = await api.post(clinic + '/families', {
    data: { days: 1, patients: [a, b].map((p) => ({ id: p.id, alias: p.firstName })) },
  })
  if (!r.ok()) throw Error('Essai de la famille indisponible')
  const { key } = await r.json()
  const phone = await web.newPage({
    baseURL,
    viewport: { width: 393, height: 852 },
    deviceScaleFactor: 2,
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
    reducedMotion: 'reduce',
  })
  await phone.goto('/famille#' + key)
  const section = phone
    .locator('.family-person')
    .filter({ has: phone.getByRole('heading', { name: 'Zoé' }) })
  const yes = section.getByRole('button', { name: 'Confirmer ma présence' }).first()
  await yes.waitFor({ timeout: 8000 })
  await phone.evaluate(() => document.fonts.ready)
  async function capture(name) {
    await phone.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    const shot = await phone.screenshot({ animations: 'disabled' })
    await sharp(shot)
      .webp({ quality: 95 })
      .toFile(dir + '/famille-' + name + '.webp')
  }
  await capture('avant')
  await yes.click()
  await section.getByText('Confirmé', { exact: true }).first().waitFor({ timeout: 8000 })
  await phone.getByRole('status').first().waitFor({ state: 'hidden', timeout: 8000 })
  await capture('apres')
  const visits = await (await api.get(clinic + '/visits')).json()
  const waiting = visits.find((v) => v.status === 'waiting' && v.chair === 1)
  const ticket = await api.post(clinic + '/visits/' + waiting.id + '/call', {
    data: { version: waiting.version, active: true },
  })
  const tv = await api.post(clinic + '/screen', { data: { previous: null } })
  if (!ticket.ok() || !tv.ok()) throw Error('Appel de démonstration impossible')
  const screen = await web.newPage({
    baseURL,
    viewport: { width: 1440, height: 960 },
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
    reducedMotion: 'reduce',
  })
  await screen.goto('/salle#' + (await tv.json()).key)
  await screen.getByText('A01', { exact: true }).waitFor({ timeout: 8000 })
  await screen.evaluate(() => document.fonts.ready)
  await sharp(await screen.screenshot({ animations: 'disabled' }))
    .webp({ quality: 95 })
    .toFile(dir + '/famille-appel.webp')
} finally {
  const r = await api.post('/api/auth/delete-anonymous-user', { data: {} })
  await web.close()
  if (!r.ok()) throw Error('Nettoyage de la démo locale à vérifier')
}
