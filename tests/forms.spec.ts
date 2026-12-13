import { test, expect } from '@playwright/test'
import { button, connect, noOverflow, removeTestAccount } from './fixture'
import { examples, type FormRecord } from '../shared/forms'
test('Questionnaire à usage unique sur téléphone, réponse en direct, relecture et PDF', async ({
  page,
  browser,
  baseURL,
}) => {
  const account = await connect(page, baseURL!, true)
  const other = await browser.newContext({
    baseURL,
    viewport: { width: 360, height: 800 },
    reducedMotion: 'reduce',
  })
  const phone = await other.newPage()
  try {
    await page.goto('/app/familles?vue=forms')
    await button(page, 'Nouveau questionnaire').click()
    await page.getByLabel('Choisir un patient').fill('Jade')
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /Jade Martin/ })
      .click()
    await button(page, 'Créer le QR code').click()
    await expect(page.getByAltText('QR code du questionnaire')).toBeVisible()
    const url = await page.getByLabel('Lien du questionnaire').inputValue()
    const key = new URL(url).hash.slice(1)
    await button(page, 'Fermer').click()
    const read = () =>
      other.request.post('/api/forms/view', { headers: { origin: baseURL! }, data: { key } })
    expect(Object.keys(await (await read()).json()).sort()).toEqual(['expiresAt', 'id', 'spec'])
    await phone.goto(url)
    await expect(phone.getByText('Préparer ma première visite')).toBeVisible()
    expect(new URL(phone.url()).hash).toBe('')
    await expect(phone.locator('body')).not.toContainText('Jade')
    await noOverflow(phone)
    await phone.getByLabel('Un proche').check()
    await phone.getByLabel('Matin').check()
    await phone.getByLabel('Après 16 h').check()
    await phone.getByLabel('Oui', { exact: true }).check()
    await phone.getByLabel('Une précision sur votre accueil ?').fill('Une question pour le secrétariat.')
    await phone.getByLabel('Je confirme que ces réponses sont fictives.').check()
    await button(phone, 'Transmettre mes réponses').click()
    await expect(phone.getByRole('heading', { name: 'Merci pour vos réponses.' })).toBeVisible()
    expect((await read()).status()).toBe(410)
    const line = page.locator('.form-row').filter({ hasText: 'Préparer ma première visite' })
    await expect(line).toContainText('À relire', { timeout: 8500 })
    await line.click()
    await expect(page.getByRole('dialog')).toContainText('Une question pour le secrétariat.')
    const download = page.waitForEvent('download')
    await button(page, 'PDF').click()
    expect((await download).suggestedFilename()).toMatch(/\.pdf$/)
    await button(page, 'Marquer comme relu').click()
    await expect(line).toContainText('Relu')
  } finally {
    await other.close()
    await removeTestAccount(account)
  }
})
test('Questionnaire famille, version figée, validation, double envoi et retrait de l’accès', async ({
  page,
  baseURL,
}) => {
  const account = await connect(page, baseURL!)
  const { root, api } = account
  try {
    const patient = await (
      await api.post(root + '/patients', { data: { firstName: 'Cléo', lastName: 'Exemple' } })
    ).json()
    const family = await (
      await api.post(root + '/families', {
        data: { patients: [{ id: patient.id, alias: 'Enfant 1' }], days: 7 },
      })
    ).json()
    const spec = { ...examples[1].spec, title: 'Questions pour le prochain rendez-vous' }
    const t = await (await api.post(root + '/forms/templates', { data: spec })).json()
    const issue = () =>
      api.post(root + '/forms', {
        data: {
          patientId: patient.id,
          templateId: t.id,
          templateVersion: t.version,
          days: 7,
          linkId: family.id,
        },
      })
    const form = await (await issue()).json()
    expect(form.key).toBeNull()
    const other = await (await issue()).json()
    expect(
      (
        await api.put(root + '/forms/templates/' + t.id, {
          data: { spec: { ...spec, title: 'Autre titre' }, version: t.version },
        })
      ).status(),
    ).toBe(200)
    expect((await issue()).status()).toBe(409)
    const view = async () => (await api.post('/api/family/view', { data: { key: family.key } })).json()
    const listed = await view()
    expect(listed.forms).toHaveLength(2)
    expect(listed.forms[0].spec.title).toBe(spec.title)
    expect(listed.forms[0].ref).toBe(listed.patients[0].ref)
    const data = {
      id: form.id,
      key: family.key,
      via: 'family',
      demo: true,
      answers: [['Mon confort'], ['Oui'], ['Question fictive'], []],
    }
    const reply = () => api.post('/api/forms/submit', { data })
    expect((await api.post('/api/forms/submit', { data: { ...data, answers: [[]] } })).status()).toBe(
      422,
    )
    expect((await Promise.all([reply(), reply()])).map((r) => r.status()).sort()).toEqual([200, 410])
    const next = await view()
    expect(next.forms).toHaveLength(1)
    expect(JSON.stringify(next)).not.toContain('Question fictive')
    expect((await api.delete(root + '/families/' + family.id, { data: {} })).status()).toBe(200)
    const records: FormRecord[] = await (await api.get(root + '/forms')).json()
    expect(records.find((r) => r.id === form.id)?.answers).toEqual(data.answers)
    expect(records.find((r) => r.id === other.id)?.status).toBe('cancelled')
  } finally {
    await removeTestAccount(account)
  }
})
