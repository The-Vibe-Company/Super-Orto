import { test, expect } from '@playwright/test'
import { connect, button, noOverflow, removeTestAccount } from './fixture'
import type { LabOrder } from '../shared/operations'

test('Bordereau par atelier, suivi du colis et journal des dispositifs sur mobile', async ({
  baseURL,
  page,
}, info) => {
  const account = await connect(page, baseURL!, true)
  try {
    await page.setViewportSize({ width: 320, height: 820 })
    await page.goto('/app/laboratoire')
    await button(page, 'Préparer un envoi').click()
    await page.getByLabel('N° de suivi du colis').fill('SU-723')
    await page.getByRole('button', { name: /Tout sélectionner/ }).click()
    await noOverflow(page)
    const download = page.waitForEvent('download')
    await button(page, 'Bordereau PDF').click()
    await (await download).saveAs(info.outputPath('bordereau.pdf'))
    await button(page, 'Marquer l’envoi').click()
    const card = page.locator('.lab-card', { hasText: 'Gabriel Henry' })
    await expect(card).toContainText('SU-723')
    await expect(card).toContainText('En fabrication')
    await card.getByLabel('Modifier la commande').click()
    await page.getByLabel('N° de lot').fill('LOT-ANG-17')
    await page.getByLabel('N° de série').fill('D-38453')
    await button(page, 'Enregistrer').click()
    await expect(card).toContainText('D-38453')
    await page.reload()
    await page.getByLabel('Chercher une commande').fill('ANG-17')
    await expect(page.locator('.lab-card')).toHaveCount(1)
    await button(page, 'Réceptionner').click()
    await expect(card).toContainText('Au cabinet')
    await noOverflow(page)
    await card.getByLabel('Historique de la commande').click()
    const entries = page.locator('.lab-history article')
    await expect(entries).toHaveCount(4)
    await expect(entries.first()).toContainText('D-38453')
    await expect(entries.first()).toContainText('SU-723')
    await expect(entries.nth(2)).not.toContainText('D-38453')
    await expect(entries.last()).toContainText('À envoyer')
  } finally {
    await removeTestAccount(account)
  }
})

test('Un envoi ne mélange ni les ateliers ni les versions et enregistre toutes les commandes une seule fois', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!, true)
  const { root, api } = account
  try {
    const read = async (): Promise<LabOrder[]> => (await api.get(root + '/lab')).json()
    const seed = await read()
    const first = seed.find((o) => o.status === 'planned')!
    for (const supplier of [first.supplier, 'Un autre atelier']) {
      expect(
        (
          await api.post(root + '/lab', {
            data: {
              supplier,
              patientId: seed[0].patientId,
              product: 'Témoin',
              status: 'planned',
              due: first.due,
            },
          })
        ).status(),
      ).toBe(201)
    }
    const all = (await read()).filter((o) => o.status === 'planned')
    const group = all.filter((o) => o.supplier === first.supplier)
    const send = (items: LabOrder[]) =>
      api.post(root + '/lab/ship', {
        data: { orders: items.map(({ id, version }) => ({ id, version })), tracking: 'TEST-47' },
      })
    expect(group.length).toBe(2)
    expect((await send(all)).status()).toBe(422)
    expect((await send([group[0], { ...group[1], version: group[1].version + 1 }])).status()).toBe(409)
    expect((await read()).filter((o) => o.status === 'planned')).toHaveLength(3)
    const both = await Promise.all([send(group), send(group)])
    expect(both.map((r) => r.status()).sort()).toEqual([200, 409])
    expect(
      (await read()).filter((o) => o.tracking === 'TEST-47' && o.status === 'ordered'),
    ).toHaveLength(2)
    for (const { id } of group)
      expect(await (await api.get(root + '/lab/' + id + '/changes')).json()).toHaveLength(2)
  } finally {
    await removeTestAccount(account)
  }
})
