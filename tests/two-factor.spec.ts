import { test, expect, request } from '@playwright/test'
import { createOTP } from '@better-auth/utils/otp'
import { base32 } from '@better-auth/utils/base32'
import { button, connect, noOverflow, removeTestAccount } from './fixture'

test('Une personne peut retrouver et fermer une autre connexion de son compte', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!)
  const second = await request.newContext({ baseURL, extraHTTPHeaders: { origin: baseURL! } })
  try {
    const { email, password } = account.user
    expect((await second.post('/api/auth/sign-in/email', { data: { email, password } })).status()).toBe(
      200,
    )
    expect((await second.get('/api/me')).status()).toBe(200)
    await page.goto('/app/parametres')
    await expect(page.locator('.device-row')).toHaveCount(2)
    await expect(page.locator('.device-row').first()).toContainText('Session actuelle')
    await button(page, 'Déconnecter').click()
    await page.getByRole('dialog').getByRole('button', { name: 'Déconnecter' }).click()
    await expect(page.locator('.device-row')).toHaveCount(1)
    expect((await second.get('/api/me')).status()).toBe(401)
    await page.reload()
    await expect(page.getByText('Session actuelle')).toBeVisible()
    await noOverflow(page)
  } finally {
    await second.dispose()
    await removeTestAccount(account)
  }
})

test('Activer la double authentification, renouveler les codes, se connecter sur un autre navigateur et désactiver', async ({
  baseURL,
  page,
  browser,
}) => {
  test.skip(
    !/^http:\/\/127\.0\.0\.1:/.test(baseURL!),
    'Vérification TOTP sur une instance locale uniquement',
  )
  const account = await connect(page, baseURL!)
  const other = await browser.newPage({ baseURL, viewport: { width: 375, height: 835 } })
  const { email, password } = account.user
  try {
    await page.setViewportSize({ width: 320, height: 820 })
    await page.goto('/app/parametres')
    await button(page, 'Activer la double authentification').click()
    await page.locator('#safety-password').fill(password)
    await button(page, 'Continuer').click()
    await expect(page.getByAltText('QR code de configuration')).toBeVisible()
    await noOverflow(page)
    await page.getByText('Saisir la clé manuellement').click()
    const manual = await page.locator('.factor-manual code').innerText()
    await button(page, 'Application configurée').click()
    await expect(page.locator('.rescue-codes code')).toHaveCount(10)
    await expect(button(page, 'Valider et activer')).toBeDisabled()
    await page.getByRole('dialog').getByRole('checkbox').check()
    await page
      .getByLabel('Code à 6 chiffres de l’application')
      .fill(await createOTP(base32.decode(manual)).totp())
    await button(page, 'Valider et activer').click()
    await expect(page.getByText('Activée', { exact: true })).toBeVisible()
    await noOverflow(page)
    await button(page, 'Nouveaux codes de secours').click()
    await page.locator('#safety-password').fill(password)
    await button(page, 'Remplacer les codes').click()
    await expect(page.locator('.rescue-codes code')).toHaveCount(10)
    const backup = await page.locator('.rescue-codes code').first().innerText()
    await page.getByRole('dialog').getByRole('checkbox').check()
    await button(page, 'Terminer').click()
    await other.goto('/app/parametres?onglet=motifs')
    await expect(other).toHaveURL(/connexion\?rubrique=parametres&onglet=motifs/)
    await other.getByLabel('Adresse e-mail').fill(email)
    await other.locator('#password').fill(password)
    await button(other, 'Se connecter').click()
    await expect(other.getByLabel('Code à 6 chiffres')).toBeVisible()
    await noOverflow(other)
    await button(other, 'Utiliser un code de secours').click()
    await other.getByLabel('Code de secours').fill(backup)
    await button(other, 'Vérifier').click()
    await expect(button(other, 'Nouveau motif')).toBeVisible()
    await button(page, 'Actualiser les appareils').click()
    await expect(page.locator('.device-row')).toHaveCount(2)
    await button(page, 'Désactiver').click()
    await page.locator('#safety-password').fill(password)
    await page.getByRole('dialog').getByRole('button', { name: 'Désactiver', exact: true }).click()
    await expect(button(page, 'Activer la double authentification')).toBeVisible()
  } finally {
    await other.close()
    const response = await page.request.post('/api/auth/delete-user', {
      headers: { origin: baseURL! },
      data: { password },
    })
    await account.api.dispose()
    expect(response.status()).toBe(200)
  }
})
