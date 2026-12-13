import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { strFromU8, unzipSync } from 'fflate'
import { PDFDocument } from 'pdf-lib'
import { button, connect, removeTestAccount, noOverflow, type register } from './fixture'
import { now, today } from '../shared/dates'
import { type Letter, lateLetter } from '../shared/letters'

async function pdfFile(account: Awaited<ReturnType<typeof register>>, id: string, letter?: Letter) {
  const pdf = await PDFDocument.create()
  pdf.addPage().drawText('Document de demonstration')
  const file = Buffer.from(await pdf.save())
  const metadata = {
    title: letter?.info.subject || 'Réponse du correspondant',
    category: 'Courrier',
    date: letter?.info.date || today(),
    letter: letter ? { id: letter.id, version: letter.version } : undefined,
  }
  const response = await account.api.post(account.root + '/patients/' + id + '/files', {
    data: file,
    headers: {
      'Content-Type': 'application/octet-stream',
      'X-File-Info': encodeURIComponent(JSON.stringify(metadata)),
    },
  })
  return { response, file }
}

test('Relance datée, retour du correspondant, pièce jointe et archive du dossier', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!, true)
  try {
    const { api, root } = account
    const list: Letter[] = await (await api.get(root + '/letters')).json()
    const letter = list.find((l) => l.status === 'delivered')!
    const resource = root + '/letters/' + letter.id
    const url = '/app/correspondants/courriers'
    const short = await (await api.get(root + '/letters?summary=1')).json()
    expect(short[0].info.body).toBeUndefined()
    expect(lateLetter(letter)).toBe(true)
    const { response, file } = await pdfFile(account, letter.patientId)
    expect(response.status()).toBe(201)
    const { id } = await response.json()
    const inSeven = now().plus({ days: 7 }).toISODate()!
    const other = await pdfFile(account, list.find((l) => l.patientId !== letter.patientId)!.patientId)
    expect(
      (
        await api.post(resource + '/events', {
          data: {
            kind: 'answered',
            on: today(),
            version: letter.version,
            channel: 'Autre',
            document: { id: (await other.response.json()).id, version: 1 },
          },
        })
      ).status(),
    ).toBe(409)
    await page.setViewportSize({ width: 390, height: 840 })
    await page.goto('/app/correspondants?fiche=' + letter.contactId)
    await page.getByRole('link', { name: 'Historique des courriers' }).click()
    await expect(page.getByLabel('Destinataire des courriers')).toHaveValue(letter.contactId!)
    await page.getByRole('button', { name: /Voir les relances/ }).click()
    await expect(page.locator('.letter-row')).toHaveCount(1)
    await page.locator('.letter-row').first().click()
    await button(page, 'Consigner une relance').click()
    await page.getByRole('combobox', { name: 'Canal', exact: true }).selectOption('Téléphone')
    await page.getByLabel('Note interne').fill('Appel de démonstration')
    await page.getByLabel('Prochaine échéance').fill(inSeven)
    await button(page, 'Confirmer').click()
    await expect(page.locator('.letter-log')).toContainText('Appel de démonstration')
    const followup = await (await api.get(resource)).json()
    expect(followup.info).toEqual(letter.info)
    expect(followup.replyDue).toBe(inSeven)
    expect(lateLetter(followup)).toBe(false)
    expect(
      (
        await api.post(resource + '/events', {
          data: {
            kind: 'answered',
            on: now().minus({ days: 1 }).toISODate(),
            channel: 'Autre',
            version: followup.version,
          },
        })
      ).status(),
    ).toBe(422)
    await noOverflow(page)
    await button(page, 'Noter la réponse').click()
    await page.getByRole('combobox', { name: 'Canal', exact: true }).selectOption('Courrier postal')
    await page.getByLabel('Joindre un document').selectOption(id)
    await page.getByLabel('Note interne').fill('Retour reçu')
    await button(page, 'Confirmer').click()
    await expect(page.locator('.letter-info')).toContainText('Réponse reçue')
    await expect(page.locator('.letter-log article')).toHaveCount(2)
    const download = page.waitForEvent('download')
    await page.locator('.letter-log a').click()
    expect(await readFile(await (await download).path())).toEqual(file)
    await noOverflow(page)
    await page.goto(url)
    await page.locator('.mail-piles .answered').click()
    await expect(page.locator('.letter-row')).toHaveCount(1)
    await expect(page.locator('.letter-row')).toContainText(letter.info.subject)
    const archive = await api.post(root + '/transfer/archive', {
      data: { patientId: letter.patientId, includeFiles: true, confirmed: true },
    })
    const records = unzipSync(new Uint8Array(await archive.body()))
    const log = JSON.parse(strFromU8(records['donnees/letter_events.json']))
    expect(log).toHaveLength(2)
    expect(log.find((e: { kind: string }) => e.kind === 'answered').file_id).toBe(id)
    const path = root + '/patients/' + letter.patientId + '/files/' + id
    expect(
      (
        await api.patch(path, {
          data: { version: 1, meta: { title: 'Autre', date: today(), category: 'Administratif' } },
        })
      ).status(),
    ).toBe(409)
    expect((await api.delete(path, { data: { version: 1 } })).status()).toBe(200)
    const timeline = await (await api.get(resource + '/events')).json()
    expect(timeline[0].fileId).toBeNull()
    expect(timeline[0].fileTitle).toBe('Réponse du correspondant')
  } finally {
    await removeTestAccount(account)
  }
})
test('Le classement du PDF reste visible et ne crée qu’une copie même avec deux requêtes simultanées', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!, true)
  try {
    const { api, root } = account
    const list: Letter[] = await (await api.get(root + '/letters')).json()
    const l = list.find((l) => l.status === 'ready')!
    const drafts = list.find((l) => l.status === 'draft')!
    expect((await pdfFile(account, drafts.patientId, drafts)).response.status()).toBe(409)
    const files = root + '/patients/' + l.patientId + '/files'
    const count = async () => (await (await api.get(files)).json()).files.length
    const before = await count()
    const attempts = await Promise.all([
      pdfFile(account, l.patientId, l),
      pdfFile(account, l.patientId, l),
    ])
    expect(attempts.map((a) => a.response.status()).sort()).toEqual([201, 409])
    expect(await count()).toBe(before + 1)
    await page.goto('/app/correspondants/courriers')
    await page.locator('.mail-piles button.ready').click()
    await page.locator('.letter-row').first().click()
    await expect(button(page, 'Copie classée')).toBeDisabled()
    await button(page, 'Marquer comme remis').click()
    await page
      .getByRole('combobox', { name: 'Canal', exact: true })
      .selectOption('Remise en main propre')
    await button(page, 'Confirmer').click()
    await expect(page.locator('.letter-log')).toContainText('Remise en main propre')
    const fresh = await (await api.get(root + '/letters/' + l.id)).json()
    expect(fresh.copyId).toBeTruthy()
    expect((await api.delete(files + '/' + fresh.copyId, { data: { version: 1 } })).status()).toBe(200)
    expect((await (await api.get(root + '/letters/' + l.id)).json()).copyId).toBeNull()
  } finally {
    await removeTestAccount(account)
  }
})
