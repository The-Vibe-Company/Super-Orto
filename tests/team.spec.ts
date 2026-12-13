import { randomUUID } from 'node:crypto'
import { now, today } from '../shared/dates'
import type { Departure } from '../shared/departures'
import { expect, test } from '@playwright/test'
import { join } from 'node:path'
import { readFile, rm } from 'node:fs/promises'
import { button, connect, credentials, register, removeTestAccount } from './fixture'
const spool = process.env.SO_MAIL_SPOOL
test.skip(!spool, 'Lancer npm run test:mail pour utiliser la boîte locale.')
async function message(email: string) {
  const file = join(spool!, email)
  await expect.poll(async () => !!(await readFile(file).catch(() => false))).toBe(true)
  const url = await readFile(file, 'utf-8')
  await rm(file)
  return url
}
async function verify(account: Awaited<ReturnType<typeof register>>) {
  const result = await account.api.get(await message(account.user.email))
  expect(result.ok()).toBe(true)
  expect((await (await account.api.get('/api/me')).json()).user.emailVerified).toBe(true)
}
test('Deux adresses confirmées, invitation, droits et retrait', async ({ baseURL, page, browser }) => {
  const owner = await connect(page, baseURL!)
  const guest = await register(baseURL!)
  const { api, root } = owner
  const path = root + '/invitations'
  try {
    const invite = { email: guest.user.email, role: 'assistant' }
    expect((await api.post(path, { data: invite })).status()).toBe(403)
    await verify(owner)
    await verify(guest)
    await page.goto('/app/parametres?onglet=equipe')
    await button(page, 'Inviter un collègue').click()
    await page.getByLabel('E-mail professionnel').fill(invite.email)
    await button(page, 'Envoyer l’invitation').click()
    await expect(page.getByRole('dialog')).toContainText('Invitation transmise')
    const url = await message(invite.email)
    const context = await browser.newContext({ baseURL, storageState: await guest.api.storageState() })
    const invitePage = await context.newPage()
    await invitePage.goto(url)
    await button(invitePage, 'Rejoindre le cabinet').click()
    await expect(invitePage.getByRole('heading', { name: /Bonjour|Bonsoir/ })).toBeVisible()
    await expect(invitePage.locator('.clinic-switch')).toContainText('Assistant')
    await invitePage.goto('/app/plan?piece=soins')
    const room = invitePage.locator('.pv-work')
    await expect(room.getByRole('link', { name: 'Cahier de liaison' })).toBeVisible()
    await expect(room).not.toContainText(
      /Préparer une consultation|Consulter les images|Palettes de séance/,
    )
    await expect(room).toContainText('0 en séance')
    await invitePage.goto('/app/plan?piece=laboratoire')
    await expect(room.getByRole('link', { name: 'Stock à vérifier' })).toBeVisible()
    await expect(room).not.toContainText('Reprendre des modèles')
    await invitePage.goto('/app/aide?sujet=presentation')
    await expect(
      invitePage.getByRole('status').filter({ hasText: 'indisponible avec votre accès' }),
    ).toBeVisible()
    await expect(invitePage.locator('.manual-results')).not.toContainText('un suivi au fauteuil')
    await expect(invitePage.locator('.manual-results')).toContainText('Enregistrer un règlement')
    await invitePage.keyboard.press('Control+k')
    const find = invitePage.getByRole('textbox', { name: 'Recherche rapide' })
    await find.fill('devis')
    await expect(invitePage.locator('.quick-results')).not.toContainText('Nouveau devis')
    await find.fill('Préparer un devis')
    await expect(invitePage.locator('.quick-results')).not.toContainText('Préparer un devis')
    await context.close()
    expect(await (await api.get(path)).json()).toHaveLength(0)
    const profile = {
      firstName: 'Nina',
      lastName: 'Exemple',
      plan: 'Plan réservé',
      goals: 'Objectif',
      alert: 'Alerte',
    }
    const person = await (await api.post(root + '/patients', { data: profile })).json()
    const dossier = root + '/patients/' + person.id
    const detail = await (await guest.api.get(dossier)).json()
    expect(detail.patient.plan).toBe('')
    expect(detail.patient.alert).toBe('')
    expect((await guest.api.get(root + '/activity')).status()).toBe(403)
    expect((await guest.api.put(root + '/work-schedules', { data: {} })).status()).toBe(403)
    expect((await guest.api.put(root + '/motifs', { data: {} })).status()).toBe(403)
    expect((await guest.api.patch(root, { data: {} })).status()).toBe(403)
    expect((await guest.api.get(root + '/transfer/runs')).status()).toBe(403)
    expect((await guest.api.get(root + '/transfer/files')).status()).toBe(403)
    for (const action of ['index', 'import', 'export', 'import/visits', 'import/notes', 'import/files'])
      expect((await guest.api.post(root + '/transfer/' + action, { data: {} })).status()).toBe(403)
    expect(
      (await guest.api.patch(root + '/transfer/reference/' + detail.patient.id, { data: {} })).status(),
    ).toBe(403)
    expect((await guest.api.get(root + '/transfer/runs/' + person.id)).status()).toBe(403)
    const history = await api.post(root + '/transfer/import/notes', {
      data: {
        demoOnly: true,
        rows: ['Séance', 'Administratif'].map((category, i) => ({
          line: 2 + i,
          patientId: person.id,
          version: detail.patient.version,
          key: {
            number: detail.patient.number,
            firstName: '',
            lastName: '',
            birthDate: '',
            sourceRef: '',
          },
          note: { category, body: 'Contenu ' + category, date: today() },
          sourceAuthor: 'Praticien Démo',
        })),
      },
    })
    expect(history.status()).toBe(201)
    const checkNotes = await (await guest.api.get(dossier)).json()
    expect(checkNotes.notes).toMatchObject([
      { category: 'Administratif', author: 'Import CSV · Praticien Démo' },
    ])
    expect((await guest.api.get(root + '/transfer/summary')).status()).toBe(403)
    expect(
      (
        await guest.api.post(root + '/transfer/archive', {
          data: { patientId: null, includeFiles: true, confirmed: true },
        })
      ).status(),
    ).toBe(403)
    expect((await guest.api.get(root + '/expenses')).status()).toBe(403)
    expect((await guest.api.get(root + '/deposits')).status()).toBe(403)
    expect((await guest.api.get(root + '/purchases')).status()).toBe(200)
    expect((await guest.api.put(root + '/booking', { data: {} })).status()).toBe(403)
    expect((await guest.api.get(root + '/booking')).status()).toBe(200)
    const templates = await (await guest.api.get(root + '/forms/templates')).json()
    expect(templates.standard.map((t: { id: string }) => t.id)).toEqual(['welcome'])
    expect(
      (
        await guest.api.post(root + '/forms', {
          data: {
            patientId: person.id,
            templateId: 'history',
            templateVersion: 1,
            days: 7,
            linkId: null,
          },
        })
      ).status(),
    ).toBe(403)
    const day = today()
    expect(
      (
        await api.post(root + '/visits', {
          data: {
            slot: { kind: 'Contrôle', minute: 610, length: 30, chair: 1, day, patientId: person.id },
          },
        })
      ).status(),
    ).toBe(201)
    for (const templateId of ['history', 'welcome']) {
      expect(
        (
          await api.post(root + '/forms', {
            data: { patientId: person.id, templateId, templateVersion: 1, days: 7, linkId: null },
          })
        ).status(),
      ).toBe(201)
    }
    const briefing = root + '/briefing?date=' + day
    expect((await (await api.get(briefing)).json())[0].pending).toBe(2)
    expect((await (await guest.api.get(briefing)).json())[0].pending).toBe(1)
    expect((await guest.api.get(root + '/letters')).status()).toBe(403)
    expect((await guest.api.post(root + '/letters/batch', { data: {} })).status()).toBe(403)
    expect((await guest.api.get(root + '/letters/' + person.id)).status()).toBe(403)
    expect((await guest.api.get(root + '/letters/' + person.id + '/events')).status()).toBe(403)
    expect(
      (await guest.api.post(root + '/letters/' + person.id + '/events', { data: {} })).status(),
    ).toBe(403)
    expect((await guest.api.get(root + '/letter-templates')).status()).toBe(403)
    expect((await guest.api.get(root + '/quote-templates')).status()).toBe(403)
    expect((await guest.api.get(root + '/directory')).status()).toBe(200)
    expect((await guest.api.get(root + '/directory/unlinked')).status()).toBe(403)
    expect(
      (await guest.api.post(root + '/directory/' + person.id + '/reconcile', { data: {} })).status(),
    ).toBe(403)
    expect((await guest.api.get(root + '/care')).status()).toBe(403)
    expect((await guest.api.get(dossier + '/care')).status()).toBe(403)
    expect(
      (
        await api.post(dossier + '/chart', {
          data: {
            version: 0,
            marking: 'bracket',
            teeth: [11],
            detail: 'Information réservée au praticien',
          },
        })
      ).status(),
    ).toBe(201)
    const fullHistory: { source: string }[] = await (await api.get(dossier + '/history')).json()
    expect(fullHistory.some((e) => e.source === 'chart')).toBe(true)
    expect(JSON.stringify(fullHistory)).not.toContain('Information réservée')
    const limitedHistory: { source: string }[] = await (await guest.api.get(dossier + '/history')).json()
    expect(limitedHistory.map((e) => e.source)).toEqual(['visit'])
    const [session] = await (await api.get(root + '/visits')).json()
    expect((await guest.api.get(root + '/colours')).status()).toBe(403)
    expect(
      (
        await guest.api.post(root + '/visits/' + session.id + '/colours', {
          data: {
            patientId: session.patientId,
            visitVersion: session.version,
            action: 'keep',
            style: 'm4556679abcc1',
          },
        })
      ).status(),
    ).toBe(403)
    expect((await (await guest.api.get(root + '/families/count')).json()).colours).toBe(0)
    expect(
      (
        await api.post(root + '/visits/' + session.id + '/colours', {
          data: {
            action: 'keep',
            style: 'm4556679abcc1',
            patientId: session.patientId,
            visitVersion: session.version,
          },
        })
      ).status(),
    ).toBe(201)
    const paletteEvents: { source: string }[] = await (await api.get(dossier + '/history')).json()
    expect(paletteEvents.some((e) => e.source === 'colour')).toBe(true)
    expect(JSON.stringify(paletteEvents)).not.toContain('m4556679abcc1')
    const secretariat: { source: string }[] = await (await guest.api.get(dossier + '/history')).json()
    expect(secretariat.some((e) => e.source === 'colour')).toBe(false)
    expect(
      (
        await api.patch(root + '/visits/' + session.id + '/status', {
          data: { version: session.version, status: 'done' },
        })
      ).status(),
    ).toBe(200)
    const [passage]: Departure[] = await (await guest.api.get(root + '/departures?date=' + day)).json()
    const checkout = root + '/visits/' + session.id + '/departure'
    const lease = await guest.api.post(checkout, {
      data: { action: 'take', previous: null, visitVersion: passage.visitVersion },
    })
    expect(lease.status()).toBe(201)
    const previous = (await lease.json()).id
    const finish = {
      action: 'finish',
      previous,
      visitVersion: passage.visitVersion,
      review: { patientVersion: passage.patientVersion, next: null, due: 0 },
      reminderOn: null,
    }
    expect((await api.post(checkout, { data: finish })).status()).toBe(409)
    await page.goto('/app/departs')
    await expect(page.locator('.exit-ticket')).toContainText('Un autre membre de l’équipe')
    await expect(button(page, 'Finaliser le départ')).toHaveCount(0)
    expect((await guest.api.post(checkout, { data: finish })).status()).toBe(201)
    await expect(page.locator('.exit-history')).toBeVisible()
    const limitedExit: { source: string }[] = await (await guest.api.get(dossier + '/history')).json()
    expect(limitedExit.filter((e) => e.source === 'departure')).toHaveLength(1)
    expect(limitedExit.some((e) => e.source === 'chart')).toBe(false)
    const bills = root + '/quotes/' + person.id + '/bills'
    expect((await guest.api.post(bills, { data: {} })).status()).toBe(403)
    expect((await guest.api.post(bills + '/' + person.id + '/credits', { data: {} })).status()).toBe(403)
    expect((await guest.api.post(dossier + '/care', { data: {} })).status()).toBe(403)
    expect(
      (
        await guest.api.post(dossier + '/notes', {
          data: { body: 'Exemple', date: '2026-03-20', category: 'Séance' },
        })
      ).status(),
    ).toBe(403)
    const who = (await (await guest.api.get('/api/me')).json()).user.id
    const contact = dossier + '/calls'
    const claim = { data: { previous: null } }
    expect((await guest.api.put(contact + '/claim', claim)).status()).toBe(200)
    expect((await api.put(contact + '/claim', claim)).status()).toBe(409)
    const call = { data: { previous: null, target: 'guardian', outcome: 'voicemail', resumeOn: null } }
    expect((await api.post(contact, call)).status()).toBe(409)
    expect((await api.delete(contact + '/claim', { data: {} })).status()).toBe(200)
    expect((await api.put(contact + '/claim', claim)).status()).toBe(409)
    expect((await guest.api.post(contact, call)).status()).toBe(201)
    expect(await (await api.get(root + '/calls/active')).json()).toEqual([])
    expect((await api.post(contact, call)).status()).toBe(409)
    const discussions = root + '/discussions'
    const team = { subject: 'Passation', body: 'Préparer le planning', urgent: true, targetId: who }
    const internal = { subject: 'Interne', body: 'Message réservé', clinical: true }
    const shared = await (await api.post(discussions, { data: team })).json()
    const privateNote = await (await api.post(discussions, { data: internal })).json()
    expect(shared.id).toBeTruthy()
    expect(privateNote.id).toBeTruthy()
    expect((await guest.api.get(discussions + '/' + privateNote.id)).status()).toBe(404)
    expect((await guest.api.post(discussions, { data: internal })).status()).toBe(403)
    expect(await (await guest.api.get(discussions + '/count')).json()).toEqual({ unread: 1, urgent: 1 })
    const link = discussions + '/' + shared.id
    expect((await guest.api.post(link + '/read', { data: { through: 1 } })).status()).toBe(204)
    expect(await (await guest.api.get(discussions + '/count')).json()).toEqual({ unread: 0, urgent: 0 })
    expect((await guest.api.post(link + '/replies', { data: { body: 'C’est fait' } })).status()).toBe(
      204,
    )
    expect(await (await api.get(discussions + '/count')).json()).toEqual({ unread: 1, urgent: 1 })
    expect((await (await api.get(link)).json()).messages).toHaveLength(2)
    const second = await (
      await api.post(root + '/patients', { data: { firstName: 'Ami', lastName: 'Exemple' } })
    ).json()
    // Two different team members try to reserve the same practitioner at once.
    const alternating = {
      day: now().startOf('week').plus({ weeks: 12 }).toISODate()!,
      minute: 540,
      length: 30,
      kind: 'Contrôle',
      practitionerId: (await (await api.get('/api/me')).json()).user.id,
      passages: [
        { start: 0, end: 10 },
        { start: 20, end: 30 },
      ],
    }
    const requests = await Promise.all(
      [api, guest.api].map((client, i) =>
        client.post(root + '/visits', {
          data: { slot: { ...alternating, chair: i + 1, patientId: i ? second.id : person.id } },
        }),
      ),
    )
    expect(requests.map((r) => r.status()).sort()).toEqual([201, 409])
    const free = requests[0].status() === 201 ? 2 : 1
    const delayed = {
      ...alternating,
      chair: free,
      patientId: free === 2 ? second.id : person.id,
      passages: [{ start: 10, end: 20 }],
    }
    expect((await guest.api.post(root + '/visits', { data: { slot: delayed } })).status()).toBe(201)
    expect(
      (
        await api.patch(root + '/members', {
          data: { userId: who, previous: 'assistant', role: 'practitioner' },
        })
      ).status(),
    ).toBe(200)
    expect((await guest.api.get(discussions + '/' + privateNote.id)).status()).toBe(200)
    const assigned = await api.post(root + '/visits', {
      data: { slot: { ...delayed, minute: 650, practitionerId: who } },
    })
    expect(assigned.status()).toBe(201)
    const [laterVisit] = await assigned.json()
    await page.goto('/app/passages?date=' + alternating.day)
    await expect(page.locator('.turn-time')).toHaveCount(3)
    await button(page, 'Afficher les noms').click()
    await page.getByRole('combobox', { name: 'Praticien' }).selectOption(who)
    await expect(page.locator('.turn-time')).toHaveCount(1)
    await expect(page.locator('.round-clock time')).toHaveText('11:00')
    await expect(button(page, 'Afficher les noms')).toBeVisible()
    await expect(page.locator('.turn-open')).toHaveCount(0)
    await button(page, 'Rendez-vous').click()
    await expect(page.locator('#visit-form').getByRole('combobox', { name: 'Praticien' })).toHaveValue(
      who,
    )
    await page.keyboard.press('Escape')
    await page.getByRole('link', { name: 'Disponibilités', exact: true }).click()
    await expect(
      page.locator('.vacancy-filters').getByRole('combobox', { name: 'Praticien' }),
    ).toHaveValue(who)
    expect(
      (
        await api.post(root + '/households', {
          data: { label: 'Foyer partagé', patientIds: [person.id, second.id] },
        })
      ).status(),
    ).toBe(201)
    await page.goto('/app/familles?vue=homes')
    await button(page, 'Planifier ensemble').click()
    await button(page, 'En parallèle').click()
    await page.locator('.siblings-times button').first().click()
    const booked = page.waitForResponse(
      (r) => r.url().endsWith('/visits') && r.request().method() === 'POST',
    )
    await button(page, 'Réserver les 2 rendez-vous').click()
    const group = await (await booked).json()
    expect(group).toHaveLength(2)
    expect(group[0].minute).toBe(group[1].minute)
    expect(group[0].chair).not.toBe(group[1].chair)
    expect(group[0].practitionerId).not.toBe(group[1].practitionerId)
    expect(group.map((v: { practitionerId: string }) => v.practitionerId)).toContain(who)
    await expect(page.getByRole('heading', { name: 'Rendez-vous réservés' })).toBeVisible()
    expect((await (await guest.api.get(dossier)).json()).patient.plan).toBe(profile.plan)
    expect((await guest.api.get(root + '/expenses')).status()).toBe(403)
    expect((await guest.api.get(root + '/deposits')).status()).toBe(403)
    expect((await guest.api.get(root + '/purchases')).status()).toBe(200)
    expect((await guest.api.post(root + '/expenses', { data: {} })).status()).toBe(403)
    const clinic = await (await api.get(root)).json()
    const date = now().plus({ weeks: 20 }).toISODate()!
    const away = { id: randomUUID(), from: date, until: date, start: 360, end: 1320 }
    const schedule = { version: clinic.version, userId: who, schedule: { week: null, absences: [away] } }
    expect((await api.put(root + '/work-schedules', { data: schedule })).status()).toBe(200)
    const slot = {
      patientId: person.id,
      practitionerId: who,
      day: date,
      minute: 600,
      chair: 1,
      kind: 'Contrôle',
      length: 30,
    }
    expect((await guest.api.post(root + '/visits', { data: { slot } })).status()).toBe(409)
    expect(
      (
        await guest.api.post(root + '/visits', {
          data: {
            slot: {
              ...slot,
              practitionerId: clinic.members.find((u: { role: string }) => u.role === 'owner').id,
            },
          },
        })
      ).status(),
    ).toBe(201)
    expect(
      (
        await api.patch(root + '/members', {
          data: { userId: who, previous: 'practitioner', role: null },
        })
      ).status(),
    ).toBe(200)
    expect((await guest.api.get(dossier)).status()).toBe(404)
    const retained = await (await api.get(root + '/visits')).json()
    expect(retained.find((v: { id: string }) => v.id === laterVisit.id)).toMatchObject({
      practitionerId: null,
      passages: null,
      version: laterVisit.version + 1,
    })
    expect((await (await api.get(root)).json()).settings.staff).toBeUndefined()
  } finally {
    await removeTestAccount(guest)
    await removeTestAccount(owner)
  }
})
test('Demande de réinitialisation et nouvelle connexion', async ({ page, baseURL }) => {
  const account = await register(baseURL!)
  const login = account.user.email
  let password = account.user.password
  try {
    await verify(account)
    await page.goto('/mot-de-passe-oublie')
    await page.getByLabel('Adresse e-mail').fill(login)
    await button(page, 'Envoyer le lien').click()
    await expect(page.getByRole('heading', { name: 'Consultez vos e-mails' })).toBeVisible()
    await page.goto(await message(login))
    const next = credentials().password
    await page.locator('#password').fill(next)
    await page.locator('#confirm').fill(next)
    await button(page, 'Enregistrer').click()
    await expect(page.getByRole('heading', { name: 'Mot de passe modifié' })).toBeVisible()
    password = next
    expect((await account.api.get('/api/me')).status()).toBe(401)
  } finally {
    const response = await account.api.post('/api/auth/sign-in/email', {
      data: { email: login, password },
    })
    expect(response.status()).toBe(200)
    expect((await account.api.get('/api/me')).status()).toBe(200)
    account.user.password = password
    await removeTestAccount(account)
  }
})
