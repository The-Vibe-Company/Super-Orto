import { test, expect, type Page } from '@playwright/test'
import { button, connect, noOverflow, removeTestAccount } from './fixture'
import { timing } from '../shared/commands'
import type { Task, Visit } from '../shared/planning'
import { now } from '../shared/dates'
import type { PatientSummary } from '../shared/models'
const input = (p: Page) => p.getByRole('textbox', { name: 'Recherche rapide' })
async function launch(p: Page) {
  await p.keyboard.press('Control+k')
  await expect(input(p)).toBeFocused()
}
test('Recherche en une phrase, du créneau au dossier, puis rappel et devis à vérifier', async ({
  baseURL,
  page,
}) => {
  const a = await connect(page, baseURL!, true)
  try {
    await page.setViewportSize({ width: 1440, height: 950 })
    await page.goto('/app')
    await expect(button(page, 'Nouveau patient')).toBeVisible()
    await launch(page)
    await page.screenshot({ path: test.info().outputPath('raccourcis-1440.png') })
    await button(page, 'Contrôle Louise mardi à 14 h').click()
    await expect(page.locator('#choice-0')).toContainText('Louise Moreau')
    await expect(page.locator('#choice-0')).toContainText('14:00')
    await page.screenshot({ path: test.info().outputPath('raccourcis-resultat-1440.png') })
    await input(page).press('Enter')
    await expect(page.locator('#visit-form .picked')).toContainText('Louise Moreau')
    await expect(page.locator('#visit-form input[type=time]')).toHaveValue('14:00')
    await expect(page.locator('#visit-form input[type=date]')).toHaveValue(timing('mardi').day!)
    await expect(page.locator('#visit-form select').first()).toHaveValue('Contrôle')
    await page.keyboard.press('Escape')
    const visits = async (): Promise<Visit[]> => (await a.api.get(a.root + '/visits')).json()
    const before = (await visits()).length
    await launch(page)
    const date = now().plus({ days: 28 }).startOf('week').toISODate()!
    await input(page).fill('Contrôle Louise Moreau le ' + date + ' à 10h20 30 min fauteuil 2')
    await input(page).press('Enter')
    await expect(page.locator('#visit-form')).toBeVisible()
    expect((await visits()).length).toBe(before)
    await button(page, 'Planifier').click()
    await expect(page.locator('#visit-form')).toHaveCount(0)
    const saved = (await visits()).find((v) => v.day === date && v.minute === 620 && v.chair === 2)
    expect(saved?.length).toBe(30)
    await launch(page)
    await input(page).fill('Contrôle Louise Moreau le ' + date + ' à 10h20 30 min fauteuil 2')
    await expect(page.locator('#choice-0')).toContainText('Conflit')
    await expect(page.locator('.quick-results')).toContainText('Autres horaires disponibles')
    await input(page).fill('Photos de Louise')
    await input(page).press('Enter')
    await expect(page).toHaveURL(/onglet=documents/)
    await expect(page.locator('.doc-photo')).toHaveCount(2)
    for (const [command, label] of [
      ['3D Louise', 'Exploration 3D'],
      ['Présenter le suivi de Louise', 'Présenter le suivi'],
      ['Présentation Louise', 'Présenter le suivi'],
    ]) {
      await launch(page)
      await input(page).fill(command)
      await input(page).press('Enter')
      const dialog = page.getByRole('dialog', { name: label })
      await expect(dialog).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)
    }
    await page.setViewportSize({ width: 320, height: 780 })
    await launch(page)
    await noOverflow(page)
    await input(page).fill('Rappeler Louise demain')
    await input(page).press('Enter')
    await expect(page.locator('#task-form .picked')).toContainText('Louise Moreau')
    await expect(page.getByLabel('Intitulé')).toHaveValue('Rappeler Louise Moreau')
    await button(page, 'Enregistrer').click()
    await expect(page.locator('#task-form')).toHaveCount(0)
    const tasks: Task[] = await (await a.api.get(a.root + '/tasks')).json()
    expect(tasks.find((t) => t.title === 'Rappeler Louise Moreau')?.dueOn).toBe(timing('demain').day)
    await launch(page)
    await input(page).fill('Quand est le prochain rendez-vous de Louise ?')
    await expect(page.locator('#choice-0')).toContainText('Louise Moreau')
    await input(page).press('Enter')
    await expect(page.getByRole('dialog')).toContainText('Louise Moreau')
    await page.keyboard.press('Escape')
    await launch(page)
    await input(page).fill('Créneaux après l’école')
    await expect(page.locator('#choice-0')).toContainText(/à 1[6-9]:/)
    await input(page).fill('Préparer un devis pour Louise')
    await input(page).press('Enter')
    await expect(page.locator('#new-quote')).toContainText('Louise Moreau')
    await noOverflow(page)
    await page.keyboard.press('Escape')
    await launch(page)
    await input(page).fill('Rédiger un courrier pour Louise')
    await input(page).press('Enter')
    await expect(page.getByRole('dialog')).toContainText('Louise Moreau')
    await noOverflow(page)
  } finally {
    await removeTestAccount(a)
  }
})
test('Si deux patients portent le même prénom, la recherche demande de choisir', async ({
  baseURL,
  page,
}) => {
  const a = await connect(page, baseURL!)
  try {
    for (const lastName of ['Étoile', 'Exemple']) {
      expect(
        (await a.api.post(a.root + '/patients', { data: { firstName: 'Claude', lastName } })).status(),
      ).toBe(201)
    }
    const list: PatientSummary[] = await (await a.api.get(a.root + '/patients')).json()
    await page.goto('/app')
    await expect(button(page, 'Nouveau patient')).toBeVisible()
    await launch(page)
    await input(page).fill('Contrôle Claude demain à 11 h')
    await expect(page.getByRole('dialog')).toContainText('Plusieurs patients')
    await input(page).press('Enter')
    await expect(input(page)).toBeVisible()
    await input(page).press('ArrowDown')
    await input(page).press('Enter')
    await expect(page.locator('#visit-form .picked')).toContainText(list[0].lastName)
    await page.keyboard.press('Escape')
    await launch(page)
    await input(page).fill('Rendez-vous Claude Étoile le 31/02/2027')
    await expect(page.getByRole('dialog')).toContainText('Cette date n’existe pas')
    await noOverflow(page)
  } finally {
    await removeTestAccount(a)
  }
})
