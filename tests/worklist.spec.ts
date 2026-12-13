import { test, expect } from '@playwright/test'
import { button, connect, noOverflow, removeTestAccount } from './fixture'
import { today, now } from '../shared/dates'
import type { Task } from '../shared/planning'

test('Tableau partagé · glisser, s’attribuer une carte et la reporter sur téléphone', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!, true)
  try {
    await page.goto('/app/taches')
    const card = page.locator('.work-card', { hasText: 'Lina Dupuis' })
    await expect(card).toContainText('Équipe')
    await card.dragTo(page.locator('.work-lane.lane-active'), {
      sourcePosition: { x: 22, y: 24 },
      targetPosition: { x: 60, y: 30 },
      steps: 8,
    })
    await expect(card).toContainText(account.user.name)
    await expect(page.locator('.work-lane.lane-active')).toContainText('Lina Dupuis')
    await page.setViewportSize({ width: 320, height: 820 })
    await page.getByLabel('Filtrer par responsable').selectOption({ label: 'Mes tâches' })
    await page.getByLabel('Rechercher dans les tâches').fill('Lina Dupuis')
    await expect(card).toBeVisible()
    await card.getByRole('button', { name: /Actions de la tâche/ }).click()
    await button(page, '+ 3 jours').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await card.getByRole('button', { name: /Terminer/ }).click()
    await expect(card).toContainText('Rouvrir')
    await noOverflow(page)
    await card.getByRole('button', { name: /Remettre à faire/ }).click()
    await expect(card).toContainText('Commencer')
    await page.reload()
    await expect(card).toBeVisible()
    const { api, root } = account
    const tasks: Task[] = await (await api.get(root + '/tasks')).json()
    expect(tasks.find((t) => t.title.startsWith('Confirmer le contrôle'))).toMatchObject({
      startedAt: null,
      doneAt: null,
      dueOn: now().plus({ days: 3 }).toISODate(),
    })
    const waiting = tasks.find((t) => t.category === 'Liste d’attente')!
    expect(
      (
        await api.patch(root + '/tasks/' + waiting.id + '/phase', {
          data: { version: waiting.version, phase: 'done' },
        })
      ).status(),
    ).toBe(422)
  } finally {
    await removeTestAccount(account)
  }
})

test('Arrêter les tâches récurrentes conserve les tâches déjà terminées et refuse la suppression sur une ancienne version', async ({
  baseURL,
  page,
}) => {
  const a = await connect(page, baseURL!)
  try {
    const { root, api } = a
    const read = async (): Promise<Task[]> => (await api.get(root + '/tasks')).json()
    await page.setViewportSize({ width: 365, height: 795 })
    await page.goto('/app/taches')
    await button(page, 'Nouvelle tâche').click()
    await page.getByLabel('Intitulé').fill('Préparer les remises mensuelles')
    await page.getByLabel('Échéance', { exact: true }).fill('2028-01-31')
    await page.getByLabel('Répétition').selectOption({ label: 'Chaque mois' })
    await page.getByLabel('Nombre de tâches').fill('4')
    await expect(page.locator('.task-run')).toContainText('30/04/2028')
    await button(page, 'Enregistrer').click()
    await expect(page.locator('.work-lane.lane-todo .work-card')).toHaveCount(4)
    const all = await read()
    expect(all.map((t) => t.dueOn)).toEqual(['2028-01-31', '2028-02-29', '2028-03-31', '2028-04-30'])
    const task = all[2]
    const move = () =>
      api.patch(root + '/tasks/' + task.id + '/phase', {
        data: { version: task.version, phase: 'done' },
      })
    const both = await Promise.all([move(), move()])
    expect(both.map((r) => r.status()).sort()).toEqual([200, 409])
    const old = await api.delete(root + '/task-series', {
      data: {
        seriesId: task.seriesId,
        position: 1,
        remaining: all.map(({ id, version }) => ({ id, version })),
      },
    })
    expect(old.status()).toBe(409)
    expect(await read()).toHaveLength(4)
    await page.reload()
    await page.locator('.work-lane.lane-todo .task-name').nth(1).click()
    await button(page, 'Arrêter la série à partir d’ici').click()
    await expect(page.locator('.series-removal li')).toHaveCount(2)
    await noOverflow(page)
    await button(page, 'Arrêter la série').click()
    await expect(page.locator('.work-lane.lane-todo .work-card')).toHaveCount(1)
    expect((await read()).map((t) => t.seriesPosition)).toEqual([1, 3])
    expect(
      (
        await api.post(root + '/task-series', {
          data: {
            task: { title: 'Choisir la date', dueOn: today(), category: 'Liste d’attente' },
            cadence: 'month',
            count: 4,
          },
        })
      ).status(),
    ).toBe(422)
  } finally {
    await removeTestAccount(a)
  }
})
