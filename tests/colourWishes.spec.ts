import { test, expect, type Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { button, connect, noOverflow, register, removeTestAccount } from './fixture'
import { now } from '../shared/dates'
import type { ColourWish } from '../shared/colours'
import type { FamilyView, CreatedLink } from '../shared/family'
import type { Visit } from '../shared/planning'

const aurora = 'm4556679abcc1'
const mint = 'c454545454545'
async function fixtures({ api, root }: Awaited<ReturnType<typeof register>>) {
  const day = now().plus({ days: 3 }).toISODate()!
  async function create(firstName: string, minute: number) {
    const patient = await (
      await api.post(root + '/patients', {
        data: { firstName, lastName: 'Fictif', phone: '06 00 00 00 00', goals: 'Ne pas transférer' },
      })
    ).json()
    const slot = {
      day,
      minute,
      length: 20,
      patientId: patient.id,
      kind: 'Contrôle',
      chair: 1,
      remark: 'Privé',
    }
    const [visit]: Visit[] = await (await api.post(root + '/visits', { data: { slot } })).json()
    return { patient, slot, visit }
  }
  const first = await create('Cléo', 840)
  const second = await create('Noé', 885)
  const { patient, visit } = first
  const a = { id: patient.id, alias: 'C.' },
    b = { id: second.patient.id, alias: 'N.' }
  async function link(...patients: { id: string; alias: string }[]): Promise<CreatedLink> {
    const res = await api.post(root + '/families', { data: { patients, days: 7 } })
    expect(res.status()).toBe(201)
    return res.json()
  }
  const family = await link(a, b)
  const other = await link(a)
  const view = async (key: string): Promise<FamilyView> =>
    (await api.post('/api/family/view', { data: { key } })).json()
  const request = (linkId = family.id, visitVersion = visit.version) =>
    api.post(root + '/visits/' + visit.id + '/colours', {
      data: { action: 'ask', linkId, patientId: patient.id, visitVersion },
    })
  const wishes = async (): Promise<ColourWish[]> => (await api.get(root + '/colours')).json()
  const reply = (id: string, version: number, style: string | null, key = family.key) =>
    api.post('/api/family/colours', { data: { key, id, version, style } })
  const count = async () => (await (await api.get(root + '/families/count')).json()).colours
  return { first, second, visit, family, other, link, view, request, wishes, reply, count }
}

test('Palettes · seule la famille invitée peut répondre pour cette séance avant relecture', async ({
  baseURL,
}) => {
  const account = await register(baseURL!)
  const { api, root } = account
  try {
    const { first, second, visit, family, other, link, view, request, wishes, reply, count } =
      await fixtures(account)
    const sibling = await link({ id: second.patient.id, alias: 'Frère' })
    expect((await request(sibling.id)).status()).toBe(409)
    const pair = await Promise.all([request(), request()])
    expect(pair.map((r) => r.status()).sort()).toEqual([201, 409])
    const { id } = await pair.find((r) => r.status() === 201)!.json()
    const exposed = await view(family.key)
    expect(exposed.patients[0].visits[0].palette).toEqual({
      id,
      version: 1,
      style: null,
      reviewed: false,
    })
    expect(exposed.patients[1].visits[0].palette).toBeUndefined()
    expect((await view(other.key)).patients[0].visits[0].palette).toBeUndefined()
    for (const hidden of [
      first.patient.id,
      second.patient.id,
      family.id,
      'Ne pas transférer',
      'Privé',
      'Fictif',
    ])
      expect(JSON.stringify(exposed)).not.toContain(hidden)
    expect((await reply(id, 1, aurora, other.key)).status()).toBe(409)
    expect((await reply(id, 1, 'bleu')).status()).toBe(422)
    expect((await reply(id, 1, null)).status()).toBe(409)
    expect((await reply(id, 1, aurora)).status()).toBe(200)
    expect(await count()).toBe(1)
    expect((await wishes())[0]).toMatchObject({
      style: aurora,
      patientId: first.patient.id,
      visitId: visit.id,
      version: 2,
    })
    expect((await reply(id, 2, null)).status()).toBe(200)
    expect(await count()).toBe(0)
    expect((await reply(id, 3, mint)).status()).toBe(200)
    const mark = (version: number) =>
      api.patch(root + '/colours/' + id, { data: { action: 'review', version } })
    expect((await mark(2)).status()).toBe(409)
    expect((await mark(4)).status()).toBe(200)
    expect((await reply(id, 5, null)).status()).toBe(409)
    expect(await count()).toBe(0)
    expect((await view(family.key)).patients[0].visits[0].palette).toEqual({
      id,
      version: 5,
      style: mint,
      reviewed: true,
    })
    expect(
      (await api.patch(root + '/colours/' + id, { data: { action: 'close', version: 5 } })).status(),
    ).toBe(200)
    expect((await view(family.key)).patients[0].visits[0].palette).toBeUndefined()
    expect(
      (
        await api.post(root + '/visits/' + visit.id + '/colours', {
          data: {
            action: 'keep',
            patientId: first.patient.id,
            visitVersion: visit.version,
            style: aurora,
          },
        })
      ).status(),
    ).toBe(201)
    expect((await wishes()).map((r) => [r.linkId, r.style, r.reason])).toEqual([
      [null, aurora, null],
      [family.id, mint, 'removed'],
    ])
    expect((await view(family.key)).patients[0].visits[0].palette).toBeUndefined()
  } finally {
    await removeTestAccount(account)
  }
})

test('Palettes · déplacement, retour à la même heure, révocation et annulation ferment les invitations', async ({
  baseURL,
}) => {
  const account = await register(baseURL!)
  const { api, root } = account
  try {
    const { first, visit, family, other, view, request, wishes, reply } = await fixtures(account)
    const { id } = await (await request()).json()
    expect((await reply(id, 1, aurora)).status()).toBe(200)
    const move = async (minute: number, version: number) => {
      const r = await api.put(root + '/visits/' + visit.id, {
        data: { slot: { ...first.slot, minute }, version },
      })
      expect(r.status()).toBe(200)
      return (await r.json()).version
    }
    const v1 = await move(960, visit.version)
    const v2 = await move(first.slot.minute, v1)
    expect((await wishes())[0]).toMatchObject({ id, reason: 'changed', style: aurora })
    expect((await view(family.key)).patients[0].visits[0].palette).toBeUndefined()
    expect((await reply(id, 2, mint)).status()).toBe(409)
    expect((await request()).status()).toBe(409)
    expect((await request(family.id, v2)).status()).toBe(201)
    const [pending] = await wishes()
    expect((await api.delete(root + '/families/' + family.id, { data: {} })).status()).toBe(200)
    expect((await reply(pending.id, 1, aurora)).status()).toBe(410)
    expect((await wishes())[0].reason).toBe('revoked')
    expect((await request(other.id, v2)).status()).toBe(201)
    const [newest] = await wishes()
    expect(
      (
        await api.patch(root + '/visits/' + visit.id + '/status', {
          data: { status: 'cancelled', version: v2 },
        })
      ).status(),
    ).toBe(200)
    expect((await reply(newest.id, 1, aurora, other.key)).status()).toBe(409)
    expect((await wishes())[0].reason).toBe('cancelled')
  } finally {
    await removeTestAccount(account)
  }
})
async function access(page: Page) {
  await noOverflow(page)
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect
    .soft(violations.map((v) => [v.id, v.nodes.slice(0, 3).map((n) => [n.target, n.failureSummary])]))
    .toEqual([])
}
test('Palettes · de la séance au téléphone, correction de la famille et relecture synchronisée au fauteuil', async ({
  baseURL,
  page,
  browser,
}) => {
  test.setTimeout(80000)
  const account = await connect(page, baseURL!)
  const familyBrowser = await browser.newContext({
    baseURL,
    reducedMotion: 'reduce',
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  })
  const phone = await familyBrowser.newPage()
  const errors: string[] = []
  for (const window of [page, phone]) window.setDefaultTimeout(7500)
  for (const window of [page, phone]) window.on('pageerror', (err) => errors.push(err.message))
  try {
    const { first, family, wishes, view, other } = await fixtures(account)
    const record = '/app/patients/' + first.patient.id
    await page.goto(record + '?onglet=rdv')
    await page.locator('.appointment-list button').first().click()
    await button(page, 'Couleurs').click()
    await page.getByRole('button', { name: /^Proposer à la famille/ }).click()
    const invite = page.getByRole('dialog', { name: 'Couleurs de la séance' })
    await expect(invite.getByRole('radio')).toHaveCount(2)
    await invite.locator('.wish-links label').filter({ hasText: 'N.' }).click()
    await expect(button(page, 'Proposer l’atelier')).toBeDisabled()
    await invite.getByRole('checkbox').check()
    await access(page)
    await button(page, 'Proposer l’atelier').click()
    await expect(button(page, 'Couleurs proposées')).toBeVisible()
    await page.goto('/app/familles?vue=couleurs')
    const item = page.locator('.wish-item')
    await expect(item).toContainText('En attente')
    await phone.goto('/famille#' + family.key)
    const events: string[] = []
    phone.on('request', (req) => {
      const path = new URL(req.url()).pathname
      if (path.startsWith('/api/')) events.push(path)
    })
    await expect(button(phone, 'Choisir mes couleurs')).toHaveCount(1)
    await expect(phone).toHaveURL(baseURL + '/famille')
    await access(phone)
    await button(phone, 'Choisir mes couleurs').tap()
    await phone.locator('.colour-view canvas').waitFor()
    await expect(button(phone, 'Partager')).toHaveCount(0)
    await button(phone, 'Riviera').tap()
    await button(phone, 'Céramique').tap()
    await button(phone, 'Continuer').tap()
    await phone.locator('.wish-world canvas').waitFor()
    await button(phone, 'Dent 11 · Cobalt').tap()
    await expect(phone.locator('.wish-key')).toContainText('Dent 11 · Cobalt')
    await access(phone)
    expect(events).not.toContain('/api/family/colours')
    expect((await wishes())[0].style).toBeNull()
    await button(phone, 'Transmettre ma palette').tap()
    await expect(button(phone, 'Modifier ma palette')).toBeVisible()
    expect((await view(other.key)).patients[0].visits[0].palette).toBeUndefined()
    await expect(item).toContainText('Riviera', { timeout: 14000 })
    await item.click()
    await expect(page.locator('.wish-caption')).toContainText('Céramique')
    await page.locator('.wish-world canvas').waitFor()
    await access(page)
    await button(phone, 'Modifier ma palette').tap()
    await button(phone, 'Sorbet').tap()
    await button(phone, 'Choisir cette palette').tap()
    await button(phone, 'Transmettre ma palette').tap()
    await expect(phone.locator('.wish-reply')).toContainText('Sorbet')
    const changed = page.getByRole('dialog', { name: 'Séance mise à jour' })
    await expect(changed).toBeVisible({ timeout: 15000 })
    await expect(button(page, 'Marquer comme lue')).toHaveCount(0)
    await changed.getByRole('button', { name: 'Fermer' }).click()
    await expect(item).toContainText('Sorbet')
    await item.click()
    await button(page, 'Marquer comme lue').click()
    await expect(item).toContainText('Consultée')
    await button(phone, 'Actualiser l’agenda').tap()
    await expect(phone.locator('.wish-reply')).toContainText('Palette vue par le cabinet')
    await expect(button(phone, 'Modifier ma palette')).toHaveCount(0)
    await expect(button(phone, 'Retirer ma palette')).toHaveCount(0)
    await button(phone, 'Voir en 3D').tap()
    await button(phone, 'Séparer').tap()
    await expect(button(phone, 'Réunir')).toBeVisible()
    await page.goto(record + '?onglet=famille&vue=couleurs')
    await expect(item).toHaveCount(1)
    await item.click()
    await button(page, 'Classer').click()
    await button(page, 'Classer la palette').click()
    await expect(item).toHaveCount(0)
    await page
      .locator('.wish-filters')
      .getByRole('button', { name: /Historique/ })
      .click()
    await expect(item).toContainText('Classée par le cabinet')
    await page.goto(record + '?onglet=historique')
    await page.getByRole('link', { name: /Palette transmise par la famille/ }).click()
    const palette = page.getByRole('dialog', { name: 'Palette de la séance' })
    await expect(palette).toContainText('Sorbet')
    await expect(palette).toContainText('Classée par le cabinet')
    await expect(palette.locator('.wish-world canvas')).toBeVisible()
    await expect(page).toHaveURL(baseURL + record + '?onglet=famille&vue=couleurs')
    await palette.getByRole('button', { name: 'Fermer' }).click()
    await button(page, 'Retour à la chronologie').click()
    await expect(page.getByRole('link', { name: /Palette transmise par la famille/ })).toBeVisible()
    expect(errors).toEqual([])
  } finally {
    await familyBrowser.close()
    await removeTestAccount(account)
  }
})
test('Palettes · choix privé au cabinet, nouvelle invitation par QR et retrait sur téléphone', async ({
  baseURL,
  page,
}) => {
  test.setTimeout(70000)
  page.setDefaultTimeout(7500)
  await page.setViewportSize({ width: 390, height: 844 })
  const account = await connect(page, baseURL!)
  try {
    const { first, family, wishes, view, other } = await fixtures(account)
    await page.goto('/app/patients/' + first.patient.id + '?onglet=famille&vue=couleurs')
    async function prepare() {
      await button(page, 'Préparer les couleurs').click()
      await page.locator('.wish-seats button').click()
    }
    await prepare()
    await access(page)
    await page.getByRole('button', { name: /^Choisir au cabinet/ }).click()
    await page.locator('.colour-view canvas').waitFor()
    await button(page, 'Aurore').click()
    await button(page, 'Choisir cette palette').click()
    await page.locator('.wish-world canvas').waitFor()
    await expect(button(page, 'Transmettre ma palette')).toHaveCount(0)
    await expect(page.locator('.wish-label')).toContainText('Cléo')
    expect(await wishes()).toHaveLength(0)
    await button(page, 'Enregistrer la palette').click()
    const item = page.locator('.wish-item')
    await expect(item).toContainText('Aurore')
    await expect(item).toContainText('Consultée')
    expect((await wishes())[0]).toMatchObject({ style: aurora, linkId: null })
    for (const key of [family.key, other.key])
      expect((await view(key)).patients[0].visits[0].palette).toBeUndefined()
    await item.click()
    await expect(button(page, 'Marquer comme lue')).toHaveCount(0)
    await button(page, 'Classer').click()
    await button(page, 'Classer la palette').click()
    await expect(item).toHaveCount(0)
    await prepare()
    await page.getByRole('button', { name: /^Proposer à la famille/ }).click()
    const invite = page.getByRole('dialog', { name: 'Couleurs de la séance' })
    await invite.getByRole('button', { name: 'Créer un lien famille' }).click()
    await page.getByLabel('Nom visible par la famille').fill('Perle')
    await page.getByRole('checkbox', { name: /dossiers sont fictifs/ }).check()
    await button(page, 'Créer le lien privé').click()
    await expect(page.getByAltText('QR code de l’espace famille')).toBeVisible()
    const url = await page.getByLabel('Lien à usage privé').inputValue()
    const key = new URL(url).hash.slice(1)
    await button(page, 'Fermer').click()
    await expect(invite.getByRole('radio', { checked: true })).toHaveCount(1)
    await expect(invite.locator('.wish-accept')).toContainText('Perle')
    await expect(button(page, 'Proposer l’atelier')).toBeDisabled()
    expect((await view(key)).patients[0].visits[0].palette).toBeUndefined()
    await invite.getByRole('checkbox').check()
    await button(page, 'Proposer l’atelier').click()
    await expect(item).toContainText('En attente')
    await access(page)
    const invitation = (await view(key)).patients[0].visits[0].palette!
    expect(invitation).toMatchObject({ style: null, reviewed: false })
    for (const old of [family.key, other.key])
      expect((await view(old)).patients[0].visits[0].palette).toBeUndefined()
    await item.click()
    await button(page, 'Retirer l’invitation').click()
    await button(page, 'Retirer l’invitation').click()
    await expect(item).toHaveCount(0)
    expect((await view(key)).patients[0].visits[0].palette).toBeUndefined()
    const all = await wishes()
    expect(all).toHaveLength(2)
    expect(all.every((w) => w.reason === 'removed')).toBeTruthy()
  } finally {
    await removeTestAccount(account)
  }
})
