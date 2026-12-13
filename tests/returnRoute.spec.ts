import { test, expect } from '@playwright/test'
import { button, register, removeTestAccount, noOverflow } from './fixture'

test('Un lien de réglage ouvre le bon onglet après connexion, même après un détour par la création de compte', async ({
  baseURL,
  page,
}) => {
  const account = await register(baseURL!)
  try {
    await page.setViewportSize({ width: 375, height: 790 })
    const link = '/app/parametres?onglet=motifs'
    const suffix = '?rubrique=parametres&onglet=motifs'
    await page.goto(link + '&recherche=Louise&dossier=12')
    await expect(page).toHaveURL(baseURL + '/connexion' + suffix)
    await expect(page.getByText('Connectez-vous pour ouvrir « Paramètres ».')).toBeVisible()
    await page.getByRole('link', { name: 'Créer un compte', exact: true }).click()
    await expect(page).toHaveURL(baseURL + '/inscription' + suffix)
    await page.getByRole('link', { name: 'Se connecter', exact: true }).click()
    await expect(page).toHaveURL(baseURL + '/connexion' + suffix)
    await page.getByRole('link', { name: 'Mot de passe oublié ?' }).click()
    await expect(page.getByRole('heading', { name: 'Mot de passe oublié ?' })).toBeVisible()
    await page.getByRole('link', { name: 'Retour à la connexion' }).click()
    await expect(page).toHaveURL(baseURL + '/connexion' + suffix)
    await expect(page.getByText('Connectez-vous pour ouvrir « Paramètres ».')).toBeVisible()
    await noOverflow(page)
    await page.getByLabel('Adresse e-mail').fill(account.user.email)
    await page.locator('#password').fill(account.user.password)
    await button(page, 'Se connecter').click()
    await expect(page).toHaveURL(baseURL + link)
    await expect(button(page, 'Nouveau motif')).toBeVisible()
    await noOverflow(page)
  } finally {
    await removeTestAccount(account)
  }
})
test('Sur le chemin d’un dossier, la connexion ne conserve que la rubrique Patients', async ({
  page,
  baseURL,
}) => {
  await page.goto('/app/patients/exemple?onglet=documents&piece=12&annotation=1')
  await expect(page).toHaveURL(baseURL + '/connexion?rubrique=patients')
  await page.goto('/app/taches?vue=reminders&dossier=42&nom=Louise')
  await expect(page).toHaveURL(baseURL + '/connexion?rubrique=taches&vue=reminders')
})
