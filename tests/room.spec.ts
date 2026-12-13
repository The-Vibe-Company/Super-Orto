import { test, expect } from '@playwright/test'
import { button, connect, noOverflow, removeTestAccount } from './fixture'
import { today } from '../shared/dates'
import type { Visit } from '../shared/planning'

test('Le comptoir masque les données, filtre un fauteuil et transfère un passage en conservant le ticket', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!, true)
  try {
    const { root, api } = account
    const get = async (): Promise<Visit[]> => (await api.get(root + '/visits')).json()
    const original = (await get()).find((v) => v.status === 'waiting' && v.ticket === 2)!
    expect(original.chair).toBe(2)
    await page.setViewportSize({ width: 320, height: 800 })
    await page.goto('/app/accueil')
    await expect(page.locator('.queue-card.stage-waiting')).toHaveCount(2)
    const blocked = page.locator('.queue-card').filter({ hasText: 'Alice Petit' })
    await expect(blocked.getByRole('button', { name: 'Appeler' })).toBeDisabled()
    await expect(blocked.getByRole('button', { name: 'Installer' })).toBeDisabled()
    await page.getByRole('button', { name: /Filtrer le fauteuil 2/i }).click()
    await expect(page.locator('.queue-card.stage-waiting')).toHaveCount(1)
    await noOverflow(page)
    await page.getByRole('button', { name: /Tous les fauteuils/ }).click()
    await button(page, 'Masquer les noms').click()
    await expect(page.locator('.waiting')).not.toContainText(
      /Alice Petit|Premier bilan|Sacha Robin|Lou Colin|Contrôle/,
    )
    await expect(page.locator('.waiting .person .avatar')).toHaveCount(0)
    await page.reload()
    await expect(button(page, 'Afficher les noms')).toBeVisible()
    await page.getByLabel('Filtrer les passages').fill('A02')
    await expect(page.locator('.queue-card')).toHaveCount(1)
    await button(page, 'Changer de fauteuil pour Ticket A02').click()
    await page.getByRole('button', { name: /Fauteuil 1.*Disponible/i }).click()
    await button(page, 'Confirmer le transfert').click()
    await expect(page.locator('.queue-card.stage-waiting')).toContainText('Fauteuil 1')
    const after = (await get()).find((v) => v.id === original.id)!
    expect(after).toMatchObject({
      chair: 1,
      arrivedAt: original.arrivedAt,
      ticket: original.ticket,
      version: original.version + 1,
      status: 'waiting',
    })
    await button(page, 'Afficher les noms').click()
    await expect(blocked.getByRole('button', { name: 'Installer' })).toBeEnabled()
    await button(page, 'Réglages de la salle').click()
    await page.getByLabel('Signaler une attente').selectOption('5')
    await page.getByRole('dialog').getByRole('button', { name: 'Terminer', exact: true }).click()
    await expect(page.locator('.stage-waiting .queue-time .late')).toHaveCount(2)
    await noOverflow(page)
    await page.setViewportSize({ width: 1440, height: 940 })
    await button(page, 'Fiche').click()
    await expect(page.getByRole('dialog', { name: 'Fiche de séance' })).toBeVisible()
    await noOverflow(page)
  } finally {
    await removeTestAccount(account)
  }
})
test('Le transfert est refusé pour un fauteuil occupé, réservé ou avec appel actif', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!)
  try {
    const { root, api } = account
    const add = async (firstName: string, chair: number, minute: number) => {
      const p = await (
        await api.post(root + '/patients', { data: { firstName, lastName: 'Fictif' } })
      ).json()
      const [v]: Visit[] = await (
        await api.post(root + '/visits', {
          data: { slot: { patientId: p.id, kind: 'Contrôle', minute, length: 30, day: today(), chair } },
        })
      ).json()
      return v
    }
    const status = async (v: Visit, state: string): Promise<Visit> =>
      (
        await api.patch(root + '/visits/' + v.id + '/status', {
          data: { version: v.version, status: state },
        })
      ).json()
    const v = await status(await add('Ana', 1, 600), 'waiting')
    const target = await status(await add('Noé', 2, 640), 'seated')
    const path = root + '/visits/' + v.id
    const move = (version: number) => api.patch(path + '/chair', { data: { version, chair: 2 } })
    expect((await move(v.version)).status()).toBe(409)
    await status(target, 'done')
    const blocker = await add('Zoé', 2, 600)
    expect((await move(v.version)).status()).toBe(409)
    await status(blocker, 'cancelled')
    expect(
      (await api.post(path + '/call', { data: { version: v.version, active: true } })).status(),
    ).toBe(200)
    expect((await move(v.version + 1)).status()).toBe(409)
    expect(
      (await api.post(path + '/call', { data: { version: v.version + 1, active: false } })).status(),
    ).toBe(200)
    const race = await Promise.all([move(v.version + 2), move(v.version + 2)])
    expect(race.map((r) => r.status()).sort()).toEqual([200, 409])
  } finally {
    await removeTestAccount(account)
  }
})
