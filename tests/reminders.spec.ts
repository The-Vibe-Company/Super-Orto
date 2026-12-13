import { expect, test } from '@playwright/test'
import { now, today } from '../shared/dates'
import { reminderBody, reminderRows, type ReminderDesk } from '../shared/reminders'
import { AxeBuilder } from '@axe-core/playwright'
import { button, connect, noOverflow, register, removeTestAccount } from './fixture'
import type { FamilyView } from '../shared/family'

async function setup({ api, root }: Awaited<ReturnType<typeof register>>) {
  const people = []
  for (const firstName of ['Mila', 'Lou']) {
    const profile = {
      firstName,
      lastName: 'Fictif',
      phone: '06 00 00 00 00',
      guardianName: 'Camille Fictif',
      guardianPhone: '07 00 00 00 00',
      alert: 'Ne pas transférer',
    }
    people.push(await (await api.post(root + '/patients', { data: profile })).json())
  }
  const [patient, other] = people
  const day = now().plus({ days: 3 }).toISODate()!
  const slot = {
    day,
    minute: 840,
    length: 25,
    patientId: patient.id,
    kind: 'Contrôle',
    chair: 1,
    remark: 'Note du secrétariat',
  }
  const visit = (await (await api.post(root + '/visits', { data: { slot } })).json())[0]
  const link = async (id: string, alias: string) =>
    (await api.post(root + '/families', { data: { days: 7, patients: [{ id, alias }] } })).json()
  const one = await link(patient.id, 'M.'),
    two = await link(patient.id, 'Enfant'),
    three = await link(other.id, 'L.')
  const createQuote = async (status: 'sent' | 'accepted') => {
    const past = now().minus({ days: 9 }).toISODate()!
    const quote = {
      patientId: patient.id,
      title: 'Essai privé',
      items: [{ label: 'Poste fictif', qty: 1, price: 9900 }],
      date: past,
      schedule: [
        { date: past, amount: 6550 },
        { date: today(), amount: 3350 },
      ],
    }
    const q = await (await api.post(root + '/quotes', { data: quote })).json()
    return (await api.patch(root + '/quotes/' + q.id, { data: { status, version: 1 } })).json()
  }
  const debt = await createQuote('accepted'),
    sent = await createQuote('sent')
  const rows = async () => {
    const res = await api.get(root + '/reminders')
    expect(res.status()).toBe(200)
    const desk: ReminderDesk = await res.json()
    expect(JSON.stringify(desk)).not.toMatch(
      /Poste fictif|secrétariat|Ne pas transférer|Essai privé|Camille|Mila/,
    )
    return reminderRows(desk, today())
  }
  const view = async (key: string): Promise<FamilyView> => {
    const res = await api.post('/api/family/view', { data: { key } })
    expect(res.status()).toBe(200)
    return res.json()
  }
  return { patient, visit, slot, one, two, three, debt, sent, rows, view }
}
test('Ciblage du lien famille, conflit entre collègues, suspension et changement d’horaire', async ({
  baseURL,
}) => {
  const account = await register(baseURL!)
  const { root, api } = account
  try {
    const { patient, visit, slot, one, two, three, rows, view, debt } = await setup(account)
    const busy = await rows()
    expect(busy.map((t) => t.kind)).toEqual(['visit', 'debt', 'quote'])
    expect(busy[1].amount).toBe(6550)
    const act = (data: object) => api.post(root + '/reminders', { data })
    const invite = reminderBody(busy[0], { action: 'portal', linkId: one.id })
    expect((await act(reminderBody(busy[1], { action: 'portal', linkId: one.id }))).status()).toBe(422)
    expect((await act(reminderBody(busy[0], { action: 'portal', linkId: three.id }))).status()).toBe(409)
    const pair = await Promise.all([act(invite), act(invite)])
    expect(pair.map((r) => r.status()).sort()).toEqual([201, 409])
    const check = async (key: string) => (await view(key)).patients[0].visits[0].requested
    expect(await check(one.key)).toBe(true)
    expect(await check(two.key)).toBeUndefined()
    expect(JSON.stringify(await view(one.key))).not.toMatch(
      /6550|Mila|Camille|secrétariat|Contrôle|Ne pas transférer|quote|amount|amounts|author|phone.*06 00/,
    )
    const rule = (paused: boolean, version: number) =>
      api.put(root + '/patients/' + patient.id + '/reminder-rule', {
        data: { version, paused, patientVersion: patient.version },
      })
    expect((await rule(true, 0)).status()).toBe(200)
    expect((await rule(false, 0)).status()).toBe(409)
    expect(await check(one.key)).toBeUndefined()
    expect((await rows()).every((r) => r.state === 'paused')).toBe(true)
    expect((await act(reminderBody((await rows())[1], { action: 'dismiss' }))).status()).toBe(409)
    expect((await rule(false, 1)).status()).toBe(200)
    expect(await check(one.key)).toBeUndefined()
    const active = (await rows())[0]
    expect((await act(reminderBody(active, { action: 'portal', linkId: two.id }))).status()).toBe(201)
    expect(await check(two.key)).toBe(true)
    expect(
      (
        await api.put(root + '/visits/' + visit.id, {
          data: { slot: { ...slot, minute: 900 }, version: visit.version },
        })
      ).status(),
    ).toBe(200)
    expect(await check(two.key)).toBeUndefined()
    expect((await rows())[0].state).toBe('ready')
    expect((await act(reminderBody(active, { action: 'dismiss' }))).status()).toBe(409)
    const [v, d] = await rows()
    expect((await act(reminderBody(v, { action: 'portal', linkId: one.id }))).status()).toBe(201)
    expect((await api.delete(root + '/families/' + one.id, { data: {} })).ok()).toBe(true)
    expect((await rows())[0].state).toBe('ready')
    const payment = {
      version: debt.version,
      date: today(),
      amount: 6550,
      method: 'Chèque',
      payer: 'Patient ou famille',
    }
    expect((await api.post(root + '/quotes/' + debt.id + '/payments', { data: payment })).status()).toBe(
      201,
    )
    expect(
      (
        await act(
          reminderBody(d, { action: 'manual', channel: 'email', recipient: 'patient', next: null }),
        )
      ).status(),
    ).toBe(409)
    expect((await rows()).some((t) => t.kind === 'debt')).toBe(false)
  } finally {
    await removeTestAccount(account)
  }
})

test('Le secrétariat sollicite un seul espace, la famille confirme sur mobile et la relance disparaît', async ({
  baseURL,
  page,
  browser,
}, info) => {
  test.setTimeout(50000)
  page.setDefaultTimeout(7500)
  const account = await connect(page, baseURL!)
  const other = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
  })
  const phone = await other.newPage()
  try {
    const { one, patient } = await setup(account)
    await page.goto('/app/taches?vue=reminders')
    await expect(page.locator('.nudge-row')).toHaveCount(3)
    const folder = (name: string) => page.locator('.nudge-folders button').filter({ hasText: name })
    await page.locator('.nudge-row').first().getByRole('button', { name: 'Préparer' }).click()
    await expect(button(page, 'Afficher dans l’espace famille')).toBeDisabled()
    await page.getByRole('radio', { name: /^M\./ }).check()
    await button(page, 'Afficher dans l’espace famille').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await folder('En attente').click()
    await expect(page.locator('.nudge-row')).toHaveCount(1)
    await phone.goto('/famille#' + one.key)
    await expect(phone.locator('.family-prompt')).toContainText('confirmer votre présence')
    await noOverflow(phone)
    await phone.screenshot({ path: info.outputPath('famille.png') })
    const audit = await new AxeBuilder({ page: phone })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
    expect(audit.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
    await button(phone, 'Confirmer ma présence').click()
    await expect(phone.getByText('Confirmé', { exact: true })).toBeVisible()
    await expect(phone.locator('.family-prompt')).toHaveCount(0)
    await expect(page.locator('.nudge-row')).toHaveCount(0, { timeout: 24000 })
    await folder('Journal').click()
    await expect(page.locator('.nudge-history-row')).toContainText('Confirmé')
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/app/finances?vue=late')
    await page.getByRole('link', { name: 'Préparer les relances' }).click()
    await expect(page.locator('.nudge-row')).toHaveCount(1)
    await button(page, 'Préparer').click()
    await expect(button(page, 'Espace famille')).toHaveCount(0)
    await expect(page.locator('.nudge-sample')).not.toContainText('65,50')
    await button(page, 'Reporter').click()
    await button(page, 'Reporter la relance').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await folder('Reportées').click()
    await button(page, 'Revoir').click()
    await button(page, 'Remettre à préparer').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await folder('À préparer').click()
    await button(page, 'Préparer').click()
    await page.getByRole('combobox', { name: 'Contact', exact: true }).selectOption('guardian')
    await page.getByRole('combobox', { name: 'Canal', exact: true }).selectOption('phone')
    await expect(page.locator('.nudge-editor')).toContainText('Camille Fictif')
    await expect(button(page, 'Consigner le contact')).toBeDisabled()
    await page.getByLabel(/Je confirme le contact/).check()
    await button(page, 'Consigner le contact').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await folder('En attente').click()
    await expect(page.locator('.nudge-row')).toContainText('Téléphone · responsable')
    await noOverflow(page)
    await page.goto('/app/patients/' + patient.id + '?onglet=taches')
    await page.getByRole('link', { name: 'Relances du dossier' }).click()
    await expect(page.locator('.nudge-row')).toHaveCount(1)
    await button(page, 'Suspendre les relances').click()
    await button(page, 'Suspendre').click()
    await expect(page.locator('.nudge-row')).toHaveCount(0)
    await folder('En pause').click()
    await expect(page.locator('.nudge-list .nudge-scope')).toContainText('Mila')
    await page.locator('.nudge-list').getByRole('button', { name: 'Réactiver les relances' }).click()
    await button(page, 'Réactiver').click()
    await folder('À préparer').click()
    await expect(page.locator('.nudge-row')).toHaveCount(2)
    await noOverflow(page)
  } finally {
    await other.close()
    await removeTestAccount(account)
  }
})
