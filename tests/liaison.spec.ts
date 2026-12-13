import { test, expect } from '@playwright/test'
import { connect, button, noOverflow, removeTestAccount } from './fixture'
import { today } from '../shared/dates'
import type { Task } from '../shared/planning'

test('Cahier de liaison sur mobile · priorité, réponse, épingle, tâche liée et résolution', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!, true)
  try {
    await page.setViewportSize({ width: 375, height: 844 })
    await page.goto('/app')
    await page.getByRole('link', { name: 'Cahier de liaison', exact: true }).click()
    await button(page, 'Nouveau sujet').click()
    await page.getByRole('textbox', { name: 'Sujet', exact: true }).fill('Vérifier la commande')
    await page.getByLabel('Choisir un patient').fill('Jade')
    await page.locator('.picker-options button').first().click()
    await page.getByLabel('Message', { exact: true }).fill('Passage de l’équipe fictive')
    await page.getByLabel('Signaler comme prioritaire').check()
    await button(page, 'Publier le sujet').click()
    await expect(page.locator('.discussion-title')).toContainText('Vérifier la commande')
    await expect(page.locator('.discussion-meta')).toContainText('Jade Martin')
    await page.getByLabel('Votre réponse').fill('Préparé')
    await button(page, 'Répondre').click()
    await expect(page.locator('.discussion-log article')).toHaveCount(2)
    await button(page, 'Épingler').click()
    await expect(button(page, 'Désépingler')).toBeVisible()
    await button(page, 'Créer une tâche').click()
    await button(page, 'Ajouter aux tâches').click()
    await expect(button(page, 'Voir la tâche')).toBeVisible()
    await noOverflow(page)
    await button(page, 'Marquer résolu').click()
    await page.getByLabel('Filtrer les sujets').selectOption('closed')
    await page.locator('.discussion-item').first().click()
    await expect(page.locator('.discussion-end')).toContainText('Sujet résolu')
    await button(page, 'Rouvrir le sujet').click()
    await page.getByLabel('Filtrer les sujets').selectOption('open')
    await expect(
      page.locator('.discussion-item').filter({ hasText: 'Vérifier la commande' }),
    ).toHaveCount(1)
    const tasks: Task[] = await (await account.api.get(account.root + '/tasks')).json()
    expect(tasks.find((t) => t.title === 'Vérifier la commande')).toMatchObject({
      urgent: true,
      dueOn: today(),
    })
  } finally {
    await removeTestAccount(account)
  }
})
test('Des réponses simultanées sont conservées et une tâche liée ne peut pas être dupliquée', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!)
  try {
    const { api, root } = account
    const url = root + '/discussions'
    const thread = await (await api.post(url, { data: { subject: 'Sujet', body: 'Initial' } })).json()
    const path = url + '/' + thread.id
    const res = await Promise.all(
      ['Première', 'Seconde'].map((body) => api.post(path + '/replies', { data: { body } })),
    )
    expect(res.map((r) => r.status())).toEqual([204, 204])
    expect((await (await api.get(path)).json()).messages).toHaveLength(3)
    const created = await Promise.all(
      [0, 1].map(() => api.post(path + '/task', { data: { version: 3, dueOn: today() } })),
    )
    expect(created.map((r) => r.status()).sort()).toEqual([201, 409])
    const practice = await (
      await api.post(url, { data: { subject: 'Confidentiel', body: 'Fictif', clinical: true } })
    ).json()
    expect(
      (
        await api.post(url + '/' + practice.id + '/task', { data: { version: 1, dueOn: today() } })
      ).status(),
    ).toBe(409)
    expect(await (await api.get(root + '/tasks')).json()).toHaveLength(1)
  } finally {
    await removeTestAccount(account)
  }
})
