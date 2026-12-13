import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { today, now } from '../shared/dates'
import { AxeBuilder } from '@axe-core/playwright'
import { button, connect, noOverflow, register, removeTestAccount } from './fixture'
import type { BillRecord } from '../shared/billing'
import { strFromU8, unzipSync } from 'fflate'

async function setup({ root, api }: Awaited<ReturnType<typeof register>>) {
  const profile = {
    firstName: 'Aélis',
    lastName: 'Exemple',
    address: '12 rue du Test',
    guardianName: 'Claude Démo',
    alert: 'Champ confidentiel',
  }
  const patient = await (await api.post(root + '/patients', { data: profile })).json()
  const date = today()
  const draft = {
    patientId: patient.id,
    date,
    title: 'Prestations de test',
    items: [
      { label: 'Premier poste', qty: 2, price: 10000 },
      { label: 'Second poste', qty: 1, price: 10001 },
    ],
    schedule: [
      { date, amount: 15000 },
      { date: now().plus({ months: 1 }).toISODate(), amount: 15001 },
    ],
    comment: 'Précision privée du devis',
  }
  const q = await (await api.post(root + '/quotes', { data: draft })).json()
  const path = root + '/quotes/' + q.id
  const invoice = {
    version: 2,
    patientVersion: patient.version,
    clinicVersion: 1,
    recipient: 'Claude Démo',
    address: '4 place Test',
    performedOn: date,
    portions: [
      { line: 0, amount: 15000 },
      { line: 1, amount: 10 },
    ],
  }
  return { path, profile, patient, q, invoice }
}
test('Deux émissions, avoirs plafonnés, copie figée, suppression et solde de caisse indépendant', async ({
  baseURL,
}) => {
  const account = await register(baseURL!)
  const { root, api } = account
  try {
    const { path, invoice, profile, patient, q } = await setup(account)
    const issue = async (data: object) => api.post(path + '/bills', { data })
    expect((await issue({ ...invoice, version: 1 })).status()).toBe(409)
    expect((await api.patch(path, { data: { status: 'accepted', version: 1 } })).ok()).toBe(true)
    expect((await issue({ ...invoice, patientVersion: 2 })).status()).toBe(409)
    expect((await issue({ ...invoice, clinicVersion: 2 })).status()).toBe(409)
    expect(
      (await issue({ ...invoice, performedOn: now().plus({ days: 1 }).toISODate() })).status(),
    ).toBe(422)
    expect(
      (await issue({ ...invoice, portions: [invoice.portions[0], invoice.portions[0]] })).status(),
    ).toBe(422)
    expect((await issue({ ...invoice, portions: [{ line: 2, amount: 1 }] })).status()).toBe(409)
    const pair = await Promise.all([issue(invoice), issue(invoice)])
    expect(pair.map((r) => r.status()).sort()).toEqual([201, 409])
    const bill: BillRecord = await pair.find((r) => r.ok())!.json()
    expect(bill).toMatchObject({ number: 1, amount: 15010, quoteId: q.id, parentId: null })
    expect(JSON.stringify(bill)).not.toMatch(/Champ confidentiel|Précision privée|chairs|members|email/)
    expect(
      (await issue({ ...invoice, version: 3, portions: [{ line: 0, amount: 5001 }] })).status(),
    ).toBe(409)
    const cancel = (version: number) => api.patch(path, { data: { version, status: 'cancelled' } })
    expect((await cancel(3)).status()).toBe(409)
    const profilePath = root + '/patients/' + patient.id
    expect(
      (
        await api.put(profilePath, { data: { profile: { ...profile, firstName: 'Après' }, version: 1 } })
      ).ok(),
    ).toBe(true)
    expect(
      (
        await api.patch(root, {
          data: { name: 'Nouveau cabinet', version: 1, settings: { address: 'Autre voie' } },
        })
      ).ok(),
    ).toBe(true)
    expect(await (await api.get(root + '/bills/' + bill.id)).json()).toEqual(bill)
    const credit = (version: number, amount: number, line = 0, id = bill.id) =>
      api.post(path + '/bills/' + id + '/credits', {
        data: { version, reason: 'Rectification', portions: [{ line, amount }] },
      })
    expect((await credit(3, 11, 1)).status()).toBe(409)
    const first = await (await credit(3, 10000)).json()
    expect(first).toMatchObject({ number: 2, amount: -10000, parentId: bill.id, parentNumber: 1 })
    expect(first.snapshot.clinic).toEqual(bill.snapshot.clinic)
    expect(first.snapshot.patient).toBe('Aélis Exemple')
    expect((await credit(4, 1, 0, first.id)).status()).toBe(404)
    expect((await credit(4, 5001)).status()).toBe(409)
    expect((await credit(4, 5000)).status()).toBe(201)
    expect((await cancel(5)).status()).toBe(409)
    expect((await credit(5, 10, 1)).status()).toBe(201)
    expect((await cancel(6)).ok()).toBe(true)
    const ledger = await (await api.get(root + '/finance')).json()
    expect(ledger.payments).toEqual([])
    expect(ledger.quotes[0].status).toBe('cancelled')
    const list = await (await api.get(root + '/bills?patient=' + patient.id)).json()
    expect(list.map((b: BillRecord) => b.number)).toEqual([4, 3, 2, 1])
    expect(list[0].snapshot).toBeUndefined()
    const archive = await api.post(root + '/transfer/archive', {
      data: { patientId: patient.id, includeFiles: false, confirmed: true },
    })
    const data = unzipSync(await archive.body())
    expect(JSON.parse(strFromU8(data['donnees/bills.json']))).toHaveLength(4)
    expect(
      (await api.patch(profilePath + '/archive', { data: { archived: true, version: 2 } })).ok(),
    ).toBe(true)
    expect((await api.delete(profilePath, { data: { version: 3 } })).ok()).toBe(true)
    expect((await api.get(root + '/bills/' + bill.id)).status()).toBe(404)
  } finally {
    await removeTestAccount(account)
  }
})

test('Depuis un dossier, facturer une part à un responsable et émettre un avoir depuis le registre mobile', async ({
  baseURL,
  page,
}, info) => {
  test.setTimeout(46000)
  const account = await connect(page, baseURL!)
  try {
    const { path, patient } = await setup(account)
    expect((await account.api.patch(path, { data: { status: 'accepted', version: 1 } })).ok()).toBe(true)
    await page.goto('/app/patients/' + patient.id + '?onglet=finances')
    await page.locator('.finance-row button').first().click()
    await button(page, 'Facturer').click()
    await button(page, 'Responsable · Claude Démo').click()
    await expect(page.getByLabel('Adresse du destinataire')).toHaveValue('')
    await page.getByLabel('Adresse du destinataire').fill('4 place Test')
    const first = page.getByLabel('Part en euros · ligne 1', { exact: true })
    const second = page.getByLabel('Part en euros · ligne 2', { exact: true })
    await expect(first).toHaveValue('150,00')
    await first.fill('201')
    await expect(button(page, 'Vérifier la pièce')).toBeDisabled()
    await page.getByLabel('Montant à répartir').fill('201,03')
    await button(page, 'Répartir').click()
    await expect(first).toHaveValue('200,00')
    await expect(second).toHaveValue('1,03')
    await button(page, 'Vérifier la pièce').click()
    const paper = page.locator('.bill-paper')
    await expect(paper).toContainText('Claude Démo')
    await expect(paper).not.toContainText('Précision privée')
    await page.getByRole('dialog').getByRole('button', { name: 'Modifier', exact: true }).click()
    await expect(second).toHaveValue('1,03')
    await button(page, 'Vérifier la pièce').click()
    await button(page, 'Émettre la facture').click()
    await expect(paper).toContainText('F-000001')
    const download = async (label: string, name: string) => {
      const pending = page.waitForEvent('download')
      await button(page, label).click()
      const doc = await pending
      await doc.saveAs(info.outputPath(name))
      return doc.suggestedFilename()
    }
    expect(await download('Télécharger le PDF', 'facture.pdf')).toContain('F-000001')
    await page.keyboard.press('Escape')
    await expect(page.locator('.bill-log')).toContainText('F-000001')
    await expect(page.locator('.quote-values')).toContainText('300,01')
    await expect(button(page, 'Annuler le devis')).toHaveCount(0)
    await page.keyboard.press('Escape')
    await button(page, 'Factures').click()
    await expect(page.locator('.bill-row')).toHaveCount(1)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/app/finances?vue=bills')
    await button(page, 'Établir une facture').click()
    await expect(page.locator('.bill-picker')).toContainText('98,98')
    await page.keyboard.press('Escape')
    await page.locator('.bill-row button').first().click()
    await button(page, 'Créer un avoir').click()
    await expect(first).toHaveValue('200,00')
    await page.getByLabel('Montant à répartir').fill('49,99')
    await button(page, 'Répartir').click()
    await expect(button(page, 'Vérifier la pièce')).toBeDisabled()
    await page.getByLabel('Motif de l’avoir').fill('Correction fictive')
    await button(page, 'Vérifier la pièce').click()
    await button(page, 'Émettre l’avoir').click()
    await expect(paper).toContainText('A-000002')
    const audit = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
    expect(audit.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
    expect(await download('Télécharger le PDF', 'avoir.pdf')).toContain('A-000002')
    await page.locator('.bill-log button').first().click()
    await expect(paper).toContainText('F-000001')
    await expect(page.locator('.bill-log')).toContainText('151,04')
    await page.keyboard.press('Escape')
    await expect(page.locator('.bill-row')).toHaveCount(2)
    await expect(page.locator('.bill-tally')).toContainText('151,04')
    await noOverflow(page)
    await page.getByLabel('Type de pièce').selectOption('credits')
    await expect(page.locator('.bill-row')).toHaveCount(1)
    await expect(page.locator('.bill-tally')).toContainText('-49,99')
    expect(await download('Registre CSV', 'registre.csv')).toContain('registre')
    const csv = await readFile(info.outputPath('registre.csv'), 'utf8')
    expect(csv).toContain(';F-000001;-49,99;Avoir')
    expect(csv).not.toContain('Aélis')
    expect(await download('Registre PDF', 'registre.pdf')).toContain('registre')
    await page.getByLabel('Type de pièce').selectOption('')
    await page.getByLabel('Rechercher une facture ou un avoir').fill('F-000001')
    await expect(page.locator('.bill-row')).toHaveCount(2)
    await button(page, 'Ouvrir le devis depuis A-000002').click()
    await expect(page.locator('.quote-details')).toContainText('A-000002')
    await noOverflow(page)
  } finally {
    await removeTestAccount(account)
  }
})
