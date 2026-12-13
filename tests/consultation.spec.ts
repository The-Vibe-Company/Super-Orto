import { test, expect, type Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { PDFDocument } from 'pdf-lib'
import { readFile } from 'node:fs/promises'
import { at, today } from '../shared/dates'
import { type PatientSummary } from '../shared/models'
import { button, connect, removeTestAccount, noOverflow } from './fixture'

async function access(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect
    .soft(
      results.violations.map((v) => [
        v.id,
        v.nodes.slice(0, 3).map((n) => [n.target, n.failureSummary]),
      ]),
    )
    .toEqual([])
}
test('Présenter les images choisies, déplacer le comparateur et imprimer un résumé sans notes', async ({
  page,
  baseURL,
}, testInfo) => {
  test.setTimeout(80000)
  const a = await connect(page, baseURL!, true)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  try {
    const people: PatientSummary[] = await (await a.api.get(a.root + '/patients')).json()
    const p = people.find((i) => i.firstName === 'Louise')!
    const path = '/app/patients/' + p.id
    await page.setViewportSize({ width: 1440, height: 960 })
    await page.goto(path)
    await button(page, 'Présenter le suivi').click()
    const modal = page.locator('.consult-setup')
    await expect(modal).toBeVisible()
    await access(page)
    await modal.getByRole('button', { name: /Images/ }).click()
    await button(page, 'Comparer les deux dernières').click()
    await page.getByLabel('Légende de l’image 1').fill('Au premier rendez-vous')
    await page.getByLabel('Légende de l’image 2').fill('Avec aligneur')
    await button(page, 'Avancer l’image 2').click()
    await expect(page.getByLabel('Légende de l’image 1')).toHaveValue('Avec aligneur')
    await button(page, 'Reculer l’image 1').click()
    await access(page)
    await modal.getByRole('button', { name: /La suite/ }).click()
    await modal.locator('textarea').fill('Penser au carnet.')
    const pdf = page.waitForEvent('download')
    await button(page, 'Résumé PDF').click()
    const output = testInfo.outputPath('consultation.pdf')
    await (await pdf).saveAs(output)
    const doc = await PDFDocument.load(await readFile(output))
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(1)
    await button(page, 'Présenter maintenant').click()
    const deck = page.getByRole('dialog', { name: 'En consultation' })
    await expect(deck).toContainText('Aligneur 8 sur 14')
    await expect(deck).not.toContainText(/Louise|Moreau|Premier échange|@|P-0007/)
    await expect(page.getByRole('heading', { name: 'Louise Moreau' })).toHaveCount(0)
    await access(page)
    await page.keyboard.press('ArrowRight')
    const slider = deck.getByRole('slider')
    await expect(slider).toHaveValue('50')
    await slider.press('ArrowLeft')
    await expect(slider).toHaveValue('49')
    await expect(deck).toContainText('Au premier rendez-vous')
    await expect(deck).not.toContainText('Moulage fictif')
    await access(page)
    await button(page, 'Côte à côte').click()
    await expect(deck.locator('figure img')).toHaveCount(2)
    await button(page, 'Vue suivante').click()
    await expect(deck.getByText('Arcade de démonstration')).toBeVisible()
    await button(page, 'Dessus').click()
    await expect(deck.getByRole('button', { name: /Télécharger/ })).toHaveCount(0)
    await page.keyboard.press('End')
    await expect(deck).toContainText('Penser au carnet.')
    await page.keyboard.press('Escape')
    await expect(deck).toContainText('Présentation en pause')
    await expect(deck).not.toContainText('carnet')
    await button(page, 'Reprendre').click()
    await expect(deck).toContainText('Penser au carnet.')
    await button(page, 'Terminer').click()
    await button(page, 'Retour à la préparation').click()
    await expect(modal.locator('textarea')).toHaveValue('Penser au carnet.')
    await button(page, 'Fermer').click()
    await expect(page.getByRole('heading', { name: 'Louise Moreau' })).toBeVisible()
    await button(page, 'Présenter le suivi').click()
    await modal.getByRole('button', { name: /La suite/ }).click()
    await expect(modal.locator('textarea')).toHaveValue('')
    expect(errors).toEqual([])
  } finally {
    await removeTestAccount(a)
  }
})

test('Présentation mobile, prénom facultatif et masquage après déplacement d’une séance par un collègue', async ({
  page,
  baseURL,
}) => {
  const a = await connect(page, baseURL!)
  try {
    const { api, root } = a
    const response = await api.post(root + '/patients', {
      data: {
        firstName: 'Alex',
        lastName: 'Fictif',
        stage: 'observation',
        comment: 'Commentaire réservé',
        alert: 'Dossier interne',
        goals: 'Objectifs internes',
      },
    })
    const p = await response.json()
    const day = at(today()).plus({ days: 3 }).toISODate()!
    const slot = {
      day,
      minute: 885,
      patientId: p.id,
      practitionerId: null,
      chair: 1,
      kind: 'Contrôle',
      length: 20,
      remark: 'Ne jamais afficher ce texte',
    }
    expect((await api.post(root + '/visits', { data: { slot } })).status()).toBe(201)
    const [v] = await (await api.get(root + '/visits')).json()
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/app/patients/' + p.id)
    await expect(page.locator('.sync-state.ready')).toBeAttached({ timeout: 10000 })
    await button(page, 'Présenter le suivi').click()
    const config = page.locator('.consult-setup')
    await config.getByLabel(/Afficher le prénom/).check()
    await config.getByRole('button', { name: /Modèle 3D/ }).click()
    await config.getByLabel('Ne pas présenter de modèle').check()
    await config.getByRole('button', { name: /La suite/ }).click()
    await config.getByRole('checkbox').check()
    await button(page, 'Présenter maintenant').click()
    const deck = page.getByRole('dialog', { name: 'En consultation' })
    await expect(deck).toContainText('Alex')
    await expect(deck).not.toContainText(/Fictif|interne|Commentaire|Objectifs/)
    await expect(deck.locator('.screen-status')).toContainText('Surveillance')
    await noOverflow(page)
    await button(page, 'Vue suivante').click()
    await expect(deck).toContainText('14:45')
    await expect(deck).not.toContainText(/Contrôle|Ne jamais afficher/)
    await noOverflow(page)
    const edited = await api.put(root + '/visits/' + v.id, {
      data: { slot: { ...slot, minute: 900 }, version: v.version },
    })
    expect(edited.ok()).toBe(true)
    await expect(deck).toContainText('Le contenu a changé', { timeout: 9000 })
    await expect(deck).not.toContainText(/Alex|14:45|15:00/)
    await expect(button(page, 'Reprendre')).toHaveCount(0)
    await button(page, 'Retour à la préparation').click()
    await expect(config.getByText(/15:00/)).toBeVisible()
    await noOverflow(page)
    const second = await (
      await api.post(root + '/patients', { data: { firstName: 'Clément', lastName: 'Exemple' } })
    ).json()
    await page.goto('/app/patients/' + second.id + '?vue=presentation')
    await expect(page.locator('.sync-state.ready')).toBeAttached({ timeout: 10000 })
    await button(page, 'Présenter maintenant').click()
    await expect(deck).toBeVisible()
    expect(
      (
        await api.patch(root + '/patients/' + second.id + '/archive', {
          data: { archived: true, version: second.version },
        })
      ).ok(),
    ).toBe(true)
    await expect(deck).toContainText('Le contenu a changé', { timeout: 9000 })
    await expect(page.getByRole('heading', { name: 'Clément Exemple' })).toHaveCount(0)
    await button(page, 'Retour à la préparation').click()
    await expect(button(page, 'Présenter maintenant')).toBeDisabled()
    await expect(page.getByText('Le dossier a été archivé.')).toBeVisible()
  } finally {
    await removeTestAccount(a)
  }
})
