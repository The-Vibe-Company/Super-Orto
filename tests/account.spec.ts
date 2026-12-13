import { test, expect } from '@playwright/test'
import { credentials } from './fixture'
for (const width of [1440, 390])
  test('Inscription, ajout, recherche et reconnexion à ' + width + ' px', async ({ page, baseURL }) => {
    const account = credentials()
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))
    await page.setViewportSize({ width, height: 890 })
    await page.goto('/inscription')
    await page.getByLabel('Nom complet').fill(account.name)
    await page.getByLabel('Adresse e-mail').fill(account.email)
    await page.locator('#password').fill(account.password)
    await page.getByRole('checkbox').check()
    await page.getByRole('button', { name: 'Créer mon compte' }).click()
    try {
      await expect(page.getByRole('button', { name: 'Nouveau patient', exact: true })).toBeVisible()
      await page.getByRole('button', { name: 'Nouveau patient', exact: true }).click()
      await page.getByLabel('Prénom *').fill('Noémie')
      await page.getByLabel('Nom *', { exact: true }).fill('Exemple')
      await page.getByLabel('Date de naissance').fill('2011-06-08')
      await page.getByRole('button', { name: 'Entourage' }).click()
      await page.getByLabel('Responsable ou contact').fill('Camille Exemple')
      await page.getByRole('button', { name: 'Traitement', exact: true }).click()
      await page.getByLabel('Statut du suivi').selectOption('active')
      await page.getByLabel('Appareillage').selectOption('Aligneurs')
      await page.getByLabel('Aligneur actuel').fill('8')
      await page.getByLabel('Nombre d’aligneurs').fill('14')
      await page.getByRole('button', { name: 'Créer le dossier' }).click()
      await expect(page.getByRole('heading', { name: 'Noémie Exemple' })).toBeVisible()
      await expect(page.getByText('Aligneur 8 sur 14')).toBeVisible()
      await page.getByRole('button', { name: 'Nouvelle note' }).first().click()
      await page.locator('textarea[name="body"]').fill('Séance de démonstration')
      await page.getByRole('button', { name: 'Ajouter la note' }).click()
      await expect(page.getByText('Séance de démonstration')).toBeVisible()
      await page.screenshot({ path: test.info().outputPath('detail-' + width + '.png') })
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
      await page.getByRole('button', { name: 'Mon compte', exact: true }).click()
      await page.getByRole('main').getByRole('button', { name: 'Se déconnecter' }).click()
      await page.getByLabel('Adresse e-mail').fill(account.email)
      await page.locator('#password').fill(account.password)
      await page.getByRole('button', { name: 'Se connecter' }).click()
      await page
        .getByRole('button', { name: /Rechercher un patient/ })
        .first()
        .click()
      await page.getByRole('textbox', { name: 'Recherche rapide' }).fill('noemie')
      await page
        .getByRole('dialog')
        .getByRole('button', { name: /Noémie Exemple/ })
        .click()
      await expect(page.getByText('Séance de démonstration')).toBeVisible()
      expect(errors).toEqual([])
    } finally {
      const response = await page.request.post('/api/auth/delete-user', {
        headers: { origin: baseURL! },
        data: { password: account.password },
      })
      expect(response.ok()).toBe(true)
    }
  })

test('Le formulaire guide la saisie et la démo reste accessible sans envoyer le formulaire', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 644 })
  await page.goto('/inscription')
  const password = page.locator('#password')
  await password.fill('exemple')
  await expect(page.getByText('Il manque 3 caractères.')).toBeVisible()
  await password.fill('exemple12')
  await expect(page.getByText('Il manque un caractère.')).toBeVisible()
  await password.fill('exemple123')
  await expect(page.locator('#password-guidance')).toBeHidden()
  await page.getByRole('button', { name: 'Afficher le mot de passe' }).click()
  await expect(password).toHaveAttribute('type', 'text')
  await page.getByRole('button', { name: 'Masquer le mot de passe' }).click()
  await expect(password).toHaveAttribute('type', 'password')
  await page.getByRole('link', { name: 'Essayer la démo' }).click()
  await expect(page.getByRole('button', { name: 'Ouvrir la démo' })).toBeEnabled()
})
