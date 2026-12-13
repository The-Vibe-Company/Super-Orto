import { test, expect } from '@playwright/test'
import { workshops } from '../src/lib/workshops'
import { topics } from '../shared/guide'
import { button, noOverflow } from './fixture'

test('Le choix initial de la démo commande les deux aperçus et partage uniquement un nom de module', async ({
  page,
  baseURL,
}) => {
  const writes: string[] = []
  page.on('request', (req) => {
    if (req.method() !== 'GET') writes.push(req.method())
  })
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (url: string) => {
          document.body.dataset.clip = url
        },
      },
    }),
  )
  await page.goto('/demo?module=autre&parcours=personnel#nepaspartager')
  await expect(button(page, 'Ouvrir la démo')).toBeEnabled()
  const select = page.getByRole('combobox', { name: /Par où commencer/ })
  await expect(select).toHaveValue('journee')
  await expect(select.getByRole('option')).toHaveCount(topics.length + workshops.length)
  await button(page, 'Écran précédent').click()
  await expect(select).toHaveValue('bilan')
  await button(page, 'Écran suivant').click()
  await expect(select).toHaveValue('journee')
  for (const t of topics) {
    await select.selectOption(t.slug)
    await expect(page).toHaveURL(new RegExp('/demo\\?module=' + t.slug + '$'))
    await expect(page.locator('.gate-monitor img')).toHaveAttribute('src', '/visite/' + t.slug + '.webp')
    await expect(page.locator('.gate-phone img')).toHaveAttribute(
      'src',
      '/visite/' + t.slug + '-mobile.webp',
    )
    await expect(page.getByRole('link', { name: 'Découvrir l’écran ' + t.label })).toHaveAttribute(
      'href',
      '/fonctionnalites/' + t.slug,
    )
  }
  await select.selectOption('imagerie')
  await button(page, 'Copier le lien de la démo').click()
  await expect(page.locator('body')).toHaveAttribute('data-clip', baseURL + '/demo?module=imagerie')
  await expect(button(page, 'Lien copié')).toBeVisible()
  expect(writes).toEqual([])
})

test('Un geste change l’écran sur mobile et le lien reste copiable sans accès au presse-papiers', async ({
  page,
  baseURL,
}) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }))
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('/demo?module=dossier')
  await expect(button(page, 'Ouvrir la démo')).toBeInViewport()
  await noOverflow(page)
  const devices = page.locator('.gate-devices')
  await devices.dispatchEvent('touchstart', { touches: [{ clientX: 240, clientY: 100, identifier: 1 }] })
  await devices.dispatchEvent('touchend', {
    changedTouches: [{ clientX: 40, clientY: 121, identifier: 1 }],
  })
  await expect(page.getByRole('combobox')).toHaveValue('parcours')
  await button(page, 'Copier le lien de la démo').click()
  await expect(page.getByLabel('Lien public vers la démo')).toHaveValue(
    baseURL + '/demo?module=parcours',
  )
  await noOverflow(page)
  await page.getByRole('link', { name: 'Retour à la visite' }).click()
  await expect(page).toHaveURL(baseURL + '/fonctionnalites/dossier')
})
