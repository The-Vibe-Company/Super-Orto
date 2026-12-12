import { expect, test } from '@playwright/test'
import { button, connect, noOverflow, removeTestAccount } from './fixture'
import { now, formatDay } from '../shared/dates'
import type { Patient } from '../shared/models'
import type { Visit } from '../shared/planning'
import type { FamilyView } from '../shared/family'

test('Espace famille sur mobile · fratrie, réservations, réponses et retrait immédiat du lien', async ({
  baseURL,
  page,
  browser,
}) => {
  const account = await connect(page, baseURL!)
  const { api, root } = account
  const other = await browser.newContext({
    baseURL,
    viewport: { width: 375, height: 820 },
    reducedMotion: 'reduce',
  })
  const phone = await other.newPage()
  const errors: string[] = []
  phone.on('pageerror', (err) => errors.push(err.message))
  page.on('pageerror', (err) => errors.push(err.message))
  try {
    const people: Patient[] = []
    for (const name of ['Liv', 'Noa']) {
      const res = await api.post(root + '/patients', {
        data: {
          firstName: name,
          lastName: 'Fictif',
          phone: '06 00 00 00 00',
          goals: 'Ne pas partager les objectifs',
        },
      })
      expect(res.status()).toBe(201)
      people.push(await res.json())
    }
    const day = now().plus({ days: 3 }).toISODate()!
    const familyDay = now().plus({ days: 7 }).toISODate()!
    const visits: Visit[] = []
    for (const [i, p] of people.entries()) {
      const res = await api.post(root + '/visits', {
        data: {
          slot: {
            patientId: p.id,
            kind: 'Contrôle',
            minute: 600 + 30 * i,
            length: 20,
            chair: 1,
            day,
            remark: 'Interne au cabinet',
          },
        },
      })
      expect(res.status()).toBe(201)
      visits.push((await res.json())[0])
    }
    await page.goto('/app/familles')
    await button(page, 'Créer un lien famille').click()
    await page.getByRole('button', { name: /Liv Fictif/ }).click()
    await button(page, 'Ajouter un membre de la famille').click()
    await page.getByRole('button', { name: /Noa Fictif/ }).click()
    await page.getByRole('checkbox').check()
    await button(page, 'Créer le lien privé').click()
    await expect(page.getByAltText('QR code de l’espace famille')).toBeVisible()
    const url = await page.getByLabel('Lien à usage privé').inputValue()
    const key = new URL(url).hash.slice(1)
    await phone.goto(url)
    await expect(phone.getByRole('heading', { name: 'Vos rendez-vous' })).toBeVisible()
    expect(new URL(phone.url()).hash.length).toBe(0)
    await noOverflow(phone)
    const view = async () =>
      other.request.post('/api/family/view', { headers: { origin: baseURL! }, data: { key } })
    const received: FamilyView = await (await view()).json()
    expect(received.patients).toHaveLength(2)
    for (const group of received.patients) {
      expect(Object.keys(group).sort()).toEqual(['ref', 'alias', 'visits', 'requests'].sort())
      expect(Object.keys(group.visits[0]).sort()).toEqual(
        ['id', 'day', 'minute', 'length', 'status', 'version'].sort(),
      )
    }
    await button(page, 'Fermer').click()
    const one = phone.locator('.family-person').first(),
      two = phone.locator('.family-person').last()
    await one.getByRole('button', { name: 'Confirmer ma présence' }).click()
    await expect(one.getByText('Confirmé')).toBeVisible()
    const list = async (): Promise<Visit[]> => (await api.get(root + '/visits')).json()
    expect((await list())[0].status).toBe('confirmed')
    const download = phone.waitForEvent('download')
    await one.getByText('Ajouter au calendrier').click()
    expect((await download).suggestedFilename()).toContain('.ics')
    await two.getByText('Annuler', { exact: true }).click()
    await button(phone, 'Envoyer ma demande').click()
    await expect(two).toContainText('Votre réservation est maintenue')
    expect((await list())[1].status).toBe('scheduled')
    await button(page, 'Actualiser les demandes').click()
    await page.getByRole('button', { name: /Demandes 1/ }).click()
    await button(page, 'Accepter l’annulation').click()
    await button(page, 'Annuler le rendez-vous').click()
    await expect(page.locator('.family-request')).toHaveCount(0)
    await button(phone, 'Actualiser l’agenda').click()
    await expect(two).toContainText('Rendez-vous annulé')
    await one.getByText('Déplacer', { exact: true }).click()
    await phone.getByLabel('Nouvelle date souhaitée').fill(familyDay)
    await phone.getByLabel('Moment de préférence').selectOption('pm')
    await button(phone, 'Envoyer ma demande').click()
    await expect(one).toContainText('Votre réservation est maintenue')
    await button(page, 'Actualiser les demandes').click()
    await button(page, 'Déplacer le rendez-vous').click()
    await expect(page.locator('#visit-form input[type=date]')).toHaveValue(familyDay)
    await button(page, 'Enregistrer').click()
    await expect(page.locator('.family-request')).toHaveCount(0)
    await button(phone, 'Actualiser l’agenda').click()
    await expect(one).toContainText('Rendez-vous déplacé')
    await expect(one).toContainText(formatDay(familyDay, 'd LLLL yyyy'))
    await one.getByText('Être rappelé').click()
    await button(phone, 'Envoyer ma demande').click()
    await one.getByRole('button', { name: 'Retirer' }).click()
    await expect(one).toContainText('Retirée')
    await page.getByRole('button', { name: /Liens actifs/ }).click()
    await button(page, 'Désactiver').click()
    await button(page, 'Désactiver le lien').click()
    await expect(page.locator('.family-link-row')).toHaveCount(0)
    expect((await view()).status()).toBe(410)
    await button(phone, 'Actualiser l’agenda').click()
    await expect(phone.getByText('Accès indisponible')).toBeVisible()
    expect(errors).toEqual([])
  } finally {
    await other.close()
    await removeTestAccount(account)
  }
})
