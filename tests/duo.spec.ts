import { test, expect, type Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { button, noOverflow } from './fixture'
import {
  startScene,
  type RelayInvitation,
  type RelayConnection,
  type RelayResponse,
  type RelayView,
} from '../shared/relay'

async function send(page: Page, base: string, path: string, data: object) {
  const response = await page.request.post('/api/duo/' + path, { data, headers: { origin: base } })
  return response
}

test('À deux · un code pour deux écrans, tour de rôle et deux réponses simultanées', async ({
  page,
  baseURL,
}) => {
  const post = (path: string, data: object) => send(page, baseURL!, path, data)
  const invitation: RelayInvitation = await (await post('open', startScene())).json()
  const { key, code } = invitation
  try {
    expect(invitation.view.paired).toBe(false)
    expect(invitation.view.remaining).toBeGreaterThan(590000)
    const joined = post('read', { key, revision: 0 })
    const family: RelayConnection = await (await post('join', { code })).json()
    expect(family.view.paired).toBe(true)
    const next: RelayView = await (await joined).json()
    expect(next.revision).toBe(1)
    expect(next.scene).toEqual(startScene())
    expect((await post('join', { code })).status()).toBe(410)
    const play = async (k: string, revision: number, action: string): Promise<RelayResponse> =>
      (await post('move', { key: k, revision, action })).json()
    const wake = post('read', { key, revision: 1 })
    const change = await play(family.key, 1, 'zoe')
    expect(change.accepted).toBe(true)
    expect((await (await wake).json()).scene.child).toBe(1)
    const choices = await Promise.all([play(family.key, 2, 'late'), play(family.key, 2, 'early')])
    expect(choices.filter((c) => c.accepted)).toHaveLength(1)
    expect(choices[0].view.scene).toEqual(choices[1].view.scene)
    expect(choices[0].view.scene.visits[1]).toBe('confirmed')
    expect((await play(key, 3, 'advance')).view.scene.visits[1]).toBe('today')
    expect((await play(family.key, 4, 'arrive')).view.scene.visits[1]).toBe('waiting')
    expect((await play(key, 5, 'call')).view.scene.visits[1]).toBe('called')
    expect((await play(key, 6, 'restart')).view.scene).toEqual(startScene())
    const last = post('read', { key: family.key, revision: 7 })
    await post('end', { key })
    expect((await last).status()).toBe(410)
  } finally {
    await post('end', { key })
  }
})
async function audit(page: Page, include: string) {
  const result = await new AxeBuilder({ page })
    .include(include)
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  const problems = result.violations.map((v) => [
    v.id,
    v.nodes.slice(0, 2).map((n) => [n.target, n.failureSummary]),
  ])
  expect.soft(problems).toEqual([])
  await noOverflow(page)
}
async function propose(page: Page) {
  await page.goto('/#famille')
  await button(page, 'Jouer à deux').click()
  const invitation = page.locator('.hand-qr img')
  await expect(invitation).toBeVisible()
  const url = await page.locator('.duo-copy a').getAttribute('href')
  if (!url) throw Error('Invitation manquante')
  return url
}

test('À deux · le téléphone de la famille et la réception se répondent, même avec le code agrandi', async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(80000)
  const second = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
  })
  const other = await second.newPage()
  const traffic: string[] = []
  for (const window of [page, other])
    window.on('request', (req) => {
      const route = new URL(req.url()).pathname
      if (route.startsWith('/api/') && !route.startsWith('/api/duo/')) traffic.push(req.method())
    })
  const desk = page.locator('.relay-desk')
  try {
    await page.setViewportSize({ width: 1366, height: 840 })
    const link = await propose(page)
    await audit(page, '#famille')
    await button(page, 'Agrandir le QR code').click()
    await expect(page.getByRole('dialog').getByRole('img')).toBeVisible()
    await audit(page, 'dialog')
    await other.goto(link)
    await expect(other).toHaveURL(baseURL + '/en-famille')
    await audit(other, '.duo-page')
    await button(other, 'Jouer la famille').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.locator('.hand-qr')).toHaveCount(0)
    await expect(button(page, 'Confirmer ma présence')).toBeDisabled()
    await expect(button(other, 'Confirmer ma présence')).toBeEnabled()
    await audit(other, '.duo-page')
    await button(other, 'Confirmer ma présence').click()
    await expect(desk).toContainText('Confirmé')
    await button(page, 'Passer au jour J').click()
    await button(other, 'Signaler mon arrivée').click()
    await button(other, 'Oui, je suis sur place').click()
    await expect(desk).toContainText('A01')
    await button(page, 'Appeler Jade au fauteuil 1').click()
    await expect(other.locator('.relay-paper')).toContainText('Fauteuil 1')
    await button(page, 'Voir le rendez-vous de Zoé').click()
    await button(other, '17:30').click()
    await expect(desk).toContainText('2 horaires proposés')
    await button(other, 'Confirmer la réservation').click()
    await expect(desk).toContainText('9 déc. · 17:30')
    await button(other, 'Jade').click()
    await expect(desk).toContainText('Fauteuil 1')
    await audit(page, '#famille')
    await button(page, 'Recommencer la scène famille').click()
    await expect(button(other, 'Confirmer ma présence')).toBeVisible()
    await button(other, 'Quitter le duo').click()
    await expect(page.locator('.relay')).toHaveAttribute('data-duo', 'solo')
    await expect(other.getByRole('link', { name: 'Voir la réception' })).toBeVisible()
    await expect(button(page, 'Confirmer ma présence')).toBeEnabled()
    expect(traffic).toEqual([])
  } finally {
    await second.close()
  }
})

test('À deux · l’invité peut rejoindre après une coupure et retrouve le choix commencé à la réception', async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(70000)
  const other = await browser.newPage({
    baseURL,
    viewport: { width: 320, height: 568 },
    reducedMotion: 'reduce',
  })
  try {
    await page.setViewportSize({ width: 375, height: 720 })
    await page.goto('/#famille')
    await page.locator('#famille').getByRole('button', { name: 'Zoé', exact: true }).click()
    await button(page, '16:30').click()
    await button(page, 'Confirmer la réservation').click()
    let blocked = true
    await page.route('**/api/duo/read', (route) => (blocked ? route.abort('failed') : route.continue()))
    await button(page, 'Jouer à deux').click()
    await expect(page.getByText('Reconnexion en cours…')).toBeVisible()
    const link = await page.locator('.duo-copy a').getAttribute('href')
    await other.goto(link!)
    await button(other, 'Jouer la famille').click()
    await expect(other.locator('.relay-paper')).toContainText('16:30')
    await expect(other.locator('.relay-paper')).toContainText('Présence confirmée')
    blocked = false
    await page.evaluate(() => window.dispatchEvent(new Event('online')))
    await expect(page.locator('.relay')).toHaveAttribute('data-duo', 'paired')
    await button(page, 'Passer au jour J').click()
    await expect(button(other, 'Signaler mon arrivée')).toBeVisible()
    await button(other, 'Signaler mon arrivée').click()
    await button(other, 'Oui, je suis sur place').click()
    await button(page, 'Appeler Zoé au fauteuil 2').click()
    await expect(other.locator('.relay-paper')).toContainText('Fauteuil 2')
    await noOverflow(page)
    await noOverflow(other)
    await button(page, 'Quitter le duo').click()
    await expect(other.getByText('Merci', { exact: false })).toBeVisible()
    await expect(page.locator('.relay')).toHaveAttribute('data-duo', 'solo')
    await expect(page.locator('.relay-desk')).toContainText('Fauteuil 2')
    await other.goto(link!)
    await button(other, 'Jouer la famille').click()
    await expect(other.locator('.duo-alert')).toContainText('a déjà servi')
  } finally {
    await other.close()
  }
})

test('À deux · QR facultatif, invitation annulée et retour au parcours en cours', async ({
  page,
  browser,
  baseURL,
}) => {
  const other = await browser.newPage({
    baseURL,
    viewport: { width: 320, height: 710 },
    reducedMotion: 'reduce',
  })
  try {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'connection', { value: { saveData: true } })
      Object.defineProperty(navigator, 'clipboard', { value: undefined })
    })
    await page.setViewportSize({ width: 320, height: 665 })
    const url = await propose(page)
    await expect(page.locator('.hand-stage')).toHaveAttribute('data-shell', 'plain')
    await button(page, 'Copier le lien').click()
    await expect(page.getByRole('textbox', { name: 'Lien à usage unique' })).toBeVisible()
    await button(page, 'Agrandir le QR code').click()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    const end = page.waitForResponse('**/api/duo/end')
    await page.locator('.relay').getByRole('button', { name: 'Annuler', exact: true }).click()
    await end
    await expect(button(page, 'Confirmer ma présence')).toBeEnabled()
    await other.goto(url)
    await button(other, 'Jouer la famille').click()
    await expect(other.locator('.duo-alert')).toContainText('a déjà servi')
    await noOverflow(page)
  } finally {
    await other.close()
  }
})
