import { expect, test } from '@playwright/test'
import { button, connect, noOverflow, removeTestAccount } from './fixture'
import { today } from '../shared/dates'
import type { PatientSummary } from '../shared/models'

test('Schéma des deux dentures, fiche de séance et tâche persistent', async ({ baseURL, page }) => {
  const account = await connect(page, baseURL!, true)
  const { root, api } = account
  try {
    await page.setViewportSize({ width: 390, height: 850 })
    const patients: PatientSummary[] = await (await api.get(root + '/patients')).json()
    const patient = patients.find((p) => p.firstName === 'Jade')!
    await page.goto('/app/patients/' + patient.id)
    await button(page, 'Schéma dentaire').click()
    await expect(page.locator('.tooth')).toHaveCount(32)
    await button(page, 'Dent 11').click()
    await button(page, 'Dent 21').click()
    await button(page, 'Attache').click()
    await page.getByLabel('Précisions').fill('Observation de démonstration')
    await button(page, 'Appliquer le repère').click()
    await expect(button(page, 'Dent 11 · Attache')).toBeVisible()
    await button(page, 'Temporaires').click()
    await expect(page.locator('.tooth')).toHaveCount(20)
    await button(page, 'Dent 55').click()
    await button(page, 'Absente').click()
    await button(page, 'Appliquer le repère').click()
    await expect(button(page, 'Dent 55 · Absente')).toBeVisible()
    await noOverflow(page)
    await page.reload()
    await expect(button(page, 'Dent 11 · Attache')).toBeVisible()
    await button(page, 'Fiche de séance').click()
    await button(page, 'Étape suivante').click()
    await page
      .getByRole('textbox', { name: 'Actes et points abordés', exact: true })
      .fill('Suivi de démonstration')
    await button(page, '6 sem.').click()
    await page.getByLabel('Créer aussi un rappel').check()
    await button(page, 'Enregistrer la séance').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await button(page, 'Dossier').click()
    await expect(page.locator('.steps')).toContainText('Aligneur 9 sur 14')
    await expect(page.locator('.notes')).toContainText('Suivi de démonstration')
    await button(page, 'Tâches').click()
    await expect(
      page.locator('.task-name').filter({ hasText: 'Organiser la prochaine séance' }),
    ).toHaveCount(1)
    expect(
      (
        await api.post(root + '/patients/' + patient.id + '/chart', {
          data: { teeth: [55], marking: 'watch', version: 0 },
        })
      ).status(),
    ).toBe(409)
    await noOverflow(page)
  } finally {
    await removeTestAccount(account)
  }
})
test('Fin au fauteuil et note en une opération avec version', async ({ page, baseURL }) => {
  const account = await connect(page, baseURL!, true)
  const { root, api } = account
  try {
    await page.goto('/app/accueil')
    const card = page.locator('.queue-card').filter({ hasText: 'Sacha Robin' })
    await card.getByRole('button', { name: 'Détails' }).click()
    await button(page, 'Fiche de séance').click()
    await page
      .getByRole('textbox', { name: 'Actes et points abordés', exact: true })
      .fill('Séance au fauteuil')
    await button(page, 'Enregistrer et terminer').click()
    await expect(page.getByRole('dialog')).toContainText('Prochain contrôle')
    const visits = await (await api.get(root + '/visits')).json()
    const visit = visits.find(
      (v: { day: string; minute: number }) => v.day === today() && v.minute === 585,
    )
    expect(visit.status).toBe('done')
    const person = await (await api.get(root + '/patients/' + visit.patientId)).json()
    expect(person.notes[0].body).toContain('Séance au fauteuil')
  } finally {
    await removeTestAccount(account)
  }
})
test('Créer et réutiliser un modèle en préservant le texte existant', async ({ page, baseURL }) => {
  const account = await connect(page, baseURL!, true)
  try {
    await page.goto('/app/parametres?onglet=modeles')
    await button(page, 'Créer un modèle').click()
    await page.getByLabel('Nom du modèle').fill('Bilan d’essai')
    await page.getByLabel('Texte du modèle').fill('Points à retenir')
    await button(page, 'Enregistrer le modèle').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.goto('/app/patients')
    await page.getByRole('link', { name: /Jade Martin/ }).click()
    await button(page, 'Nouvelle note').click()
    await page.locator('#new-note textarea').fill('Texte préalable')
    await page.getByLabel('Modèle de note').selectOption({ label: 'Bilan d’essai' })
    await button(page, 'Ajouter à la suite').click()
    await button(page, 'Ajouter la note').click()
    await expect(page.locator('.notes')).toContainText('Texte préalable Points à retenir')
  } finally {
    await removeTestAccount(account)
  }
})
