import { addHousehold } from './households.ts'
import { examples as builtInForms } from '../../shared/forms.ts'
import { insertDiscussion } from './liaison.ts'
import { makeEnvelope } from './letters.ts'
import { contactSchema, lookup } from '../../shared/directory.ts'
import { insertContact } from './directory.ts'
import { addExpenseSchema } from '../../shared/expenses.ts'
import { insertExpenses } from './expenses.ts'
import { randomUUID } from 'node:crypto'
import { logProgress, insertCare } from './treatment.ts'
import type { PoolClient } from 'pg'
import type { Context } from '../http.ts'
import { addSupply, writeOrder } from './operations.ts'
import { labSchema, stockSchema } from '../../shared/operations.ts'
import { coverageSchema } from '../../shared/coverage.ts'
import { insertCoverage } from './coverage.ts'
import { quoteSchema, splitAmount, type PaymentMethod } from '../../shared/finance.ts'
import { issueInvoice } from './billing.ts'
import { insertQuote, recordPayment } from './finance.ts'
import { readFile } from 'node:fs/promises'
import { inspectFile, insertFile } from './media.ts'
import { insertChartEntry } from './clinical.ts'
import { Router } from 'express'
import { patientName, profileSchema, type Patient } from '../../shared/models.ts'
import { taskSchema, visitSchema, type VisitStatus, type Slot } from '../../shared/planning.ts'
import { now, today } from '../../shared/dates.ts'
import { transaction } from '../db.ts'
import { requireOwner, audit, HttpError } from '../http.ts'
import { insertPatient, reopenAfterDeletion } from './patients.ts'
import { insertTask, insertVisit, scheduleLock } from './planning.ts'

export const examplesRouter = Router({ mergeParams: true })
async function prepareExamples() {
  return Promise.all(
    ['modele.webp', 'modele-aligneur.webp'].map(async (name) =>
      inspectFile(await readFile(new URL('../assets/' + name, import.meta.url))),
    ),
  )
}
let examples: ReturnType<typeof prepareExamples> | undefined
const names = [
  'Jade Martin',
  'Sacha Robin',
  'Lou Colin',
  'Alice Petit',
  'Léon Bernard',
  'Tom Robert',
  'Louise Moreau',
  'Inès Masson',
  'Gabriel Henry',
  'Ambre Michel',
  'Lina Dupuis',
  'Oscar Huet',
  'Anna Dumont',
  'Max Noël',
  'Yanis Simon',
  'Zoé Martin',
]
const treatments = [
  'Aligneurs',
  'Multi-attaches',
  'À définir',
  'Aligneurs',
  'Contention',
  'Appareil amovible',
] as const
const categories: Slot['kind'][] = [
  'Aligneurs',
  'Pose de bagues',
  'Premier bilan',
  'Contrôle',
  'Contention',
  'Empreintes',
]
function date(offset: number) {
  return now().plus({ days: offset }).toISODate()!
}

export async function insertExamples(db: PoolClient, ctx: Context) {
  const { clinicId } = ctx
  const pictures = await (examples ??= prepareExamples())
  const settings = await scheduleLock(db, clinicId)
  const exists = await db.query('SELECT id FROM patients WHERE clinic_id=$1 AND is_example LIMIT 1', [
    clinicId,
  ])
  if (exists.rowCount) throw new HttpError(409, 'Des exemples sont déjà présents dans le cabinet.')
  const demoContacts = []
  for (const [name, specialty, practice, city, email, phone] of [
    [
      'Dr A. Exemple',
      'Chirurgie dentaire',
      'Cabinet des Batignolles',
      'Paris',
      'adresseur@example.com',
      '00 00 00 00 80',
    ],
    [
      'Lou Legrand',
      'Orthophonie',
      'Maison du parc',
      'Clichy',
      'orthophonie@example.com',
      '00 00 00 00 81',
    ],
    [
      'Dr Camille Dubois',
      'Pédodontie',
      'Les Petits Sourires',
      'Courbevoie',
      'pediatrie@example.com',
      '00 00 00 00 82',
    ],
    ['Dr L. Fontaine', 'ORL', 'Centre Azur', 'Paris', 'orl@example.com', '00 00 00 00 83'],
  ]) {
    const info = contactSchema.parse({
      name,
      practice,
      specialty,
      city,
      email,
      phone,
      notes: 'Correspondant fictif.',
    })
    const saved = await db.query(
      'SELECT id FROM correspondents WHERE clinic_id=$1 AND lookup=$2 AND archived_at IS NULL',
      [clinicId, lookup(info)],
    )
    demoContacts.push({
      id: saved.rows[0]?.id ?? (await insertContact(db, clinicId, info, true)).id,
      name,
    })
  }
  const people: Patient[] = []
  for (const [i, name] of names.entries()) {
    const [firstName, lastName] = name.split(' ')
    const appliance = treatments[i % 6]
    const stage =
      appliance === 'Contention'
        ? 'retention'
        : appliance === 'À définir'
          ? 'consultation'
          : i === 11
            ? 'observation'
            : 'active'
    const referrer = i % 3 ? demoContacts[i % 4] : undefined
    const p = await insertPatient(
      db,
      clinicId,
      profileSchema.parse({
        firstName,
        portrait: i + 1,
        lastName,
        appliance,
        stage,
        birthDate: now()
          .minus({ years: 12 + (i % 14), days: 23 * i + 8 })
          .toISODate(),
        city: ['Paris', 'Clichy', 'Levallois-Perret', 'Courbevoie'][i % 4],
        email: 'exemple-' + i + '@example.com',
        phone: '00 00 00 00 ' + String(i + 10),
        guardianName: [0, 15].includes(i) ? 'Camille Martin' : '',
        guardianPhone: [0, 15].includes(i) ? '00 00 00 00 90' : '',
        relationship: [0, 15].includes(i) ? 'Parent' : '',
        referrer: referrer?.name ?? '',
        startDate: stage === 'consultation' ? '' : date(-80 - i * 10),
        endDate: stage === 'consultation' ? '' : date(100 + i * 9),
        step: appliance === 'Aligneurs' ? 8 : stage === 'active' ? 2 : 0,
        total: appliance === 'Aligneurs' ? 14 : stage === 'active' ? 6 : 0,
        nextCheck: i === 10 ? date(-3) : i === 13 ? date(3) : '',
        comment: 'Dossier fictif pour découvrir le cabinet.',
        goals: i === 0 ? 'Revoir ensemble les étapes du traitement.' : '',
      }),
      true,
      referrer?.id ?? null,
    )
    people.push(p)
    if (appliance === 'Aligneurs') {
      await logProgress(db, ctx, p.id, { ...p, step: 1 }, 'Début du suivi', p.startDate)
      await insertCare(db, ctx, p.id, date(-42), {
        kind: 'delivery',
        first: 1,
        last: 7,
        arch: 'Haut et bas',
        lot: 'AZ-001',
        memo: '',
        appliance,
        total: p.total,
      })
      await insertCare(db, ctx, p.id, date(-7), {
        kind: 'delivery',
        first: 8,
        last: 10,
        arch: 'Haut et bas',
        lot: 'AZ-002',
        memo: 'Lot de démonstration.',
        appliance,
        total: p.total,
      })
      await logProgress(db, ctx, p.id, p, 'Progression', date(-6))
      const series = randomUUID()
      const start = i === 6 ? -2 : 3
      for (let j = 0; j < 3; j++) {
        const day = date(start + j * 12)
        await insertCare(
          db,
          ctx,
          p.id,
          day,
          {
            kind: 'milestone',
            title: 'Point d’étape',
            step: j + 9,
            appliance,
            total: p.total,
            memo: 'Calendrier fictif.',
            initialDay: day,
          },
          series,
        )
      }
    }
    if (i === 0 || i === 6) {
      for (const [j, file] of pictures.entries()) {
        await insertFile(
          db,
          clinicId,
          p.id,
          ctx.user.id,
          {
            date: date(j === 0 ? -14 : -7),
            category: 'Modèle',
            title: j === 0 ? 'Moulage fictif' : 'Moulage fictif avec aligneur',
          },
          file,
        )
      }
    }
    if (stage === 'active') {
      await insertChartEntry(db, clinicId, p.id, ctx.user.id, {
        version: 0,
        teeth: [14, 13, 23, 24],
        marking: appliance === 'Aligneurs' ? 'attachment' : 'bracket',
        detail: 'Exemple de repérage.',
      })
      await insertChartEntry(db, clinicId, p.id, ctx.user.id, {
        version: 1,
        teeth: [36, 46],
        marking: 'note',
        detail: 'Repère de démonstration.',
      })
    }
    await audit(db, ctx, 'Dossier de démonstration créé', p.id)
    await db.query(
      'INSERT INTO notes(clinic_id,patient_id,author_id,title,body,category,date) VALUES ($1,$2,$3,$4,$5,$6,$7)',
      [
        clinicId,
        p.id,
        ctx.user.id,
        'Premier échange',
        'Exemple de note. La famille préfère les rendez-vous après 16 h.',
        'Appel',
        date(-20 - i),
      ],
    )
  }
  await addHousehold(db, clinicId, {
    label: 'Famille Martin',
    contact: 'Camille Martin',
    phone: '00 00 00 00 90',
    email: 'camille.martin@example.com',
    preference: 'late',
    patientIds: [people[0].id, people[15].id],
  })
  for (const [i, state] of [
    [1, 'draft'],
    [2, 'ready'],
    [4, 'delivered'],
  ] as const) {
    const patient = people[i]
    const contactId = patient.referrerId!
    const body =
      'Bonjour,\n\nJe vous remercie de m’avoir adressé ' +
      patient.firstName +
      ' ' +
      patient.lastName +
      '. Je reste disponible pour un échange afin de coordonner nos prochains rendez-vous.\n\nBien cordialement,'
    const info = await makeEnvelope(db, ctx, {
      patientId: patient.id,
      contactId,
      subject: 'Suivi de ' + patient.firstName + ' ' + patient.lastName,
      body,
      date: date(-7),
      replyBy: date(state === 'delivered' ? -1 : 10),
    })
    await db.query(
      `INSERT INTO letters(clinic_id,patient_id,contact_id,status,info,approved_at,approved_by,delivered_at)
      VALUES($1,$2,$3,$4,$5,CASE WHEN $4<>'draft' THEN now()-interval '6 days' END,
      CASE WHEN $4<>'draft' THEN $6 END,CASE WHEN $4='delivered' THEN now()-interval '5 days' END)`,
      [clinicId, patient.id, contactId, state, info, ctx.user.name],
    )
  }
  await insertDiscussion(
    db,
    ctx,
    {
      subject: 'Préparer le prochain passage',
      body: 'Pense-bête pour l’accueil · vérifier les coordonnées du responsable et préparer la liste des prochains rendez-vous.',
      patientId: people[0].id,
      targetId: ctx.user.id,
      clinical: false,
      urgent: false,
    },
    true,
  )
  await insertDiscussion(db, ctx, {
    subject: 'Photos de suivi',
    body: 'Les deux modèles de démonstration sont disponibles dans Documents. Ouvrir le comparateur lors de la prochaine séance.',
    patientId: people[6].id,
    targetId: null,
    clinical: true,
    urgent: false,
  })
  await db.query(
    `INSERT INTO questionnaires(clinic_id,patient_id,spec,expires_at,created_at,answers,submitted_at,reviewed_at,reviewer)
     VALUES($1,$2,$3,now()+interval '1 day',now()-interval '3 days',$4,now()-interval '2 days',now()-interval '1 day',$5)`,
    [
      clinicId,
      people[0].id,
      builtInForms[1].spec,
      JSON.stringify([
        ['Les prochaines étapes'],
        ['Non'],
        [],
        ['Revoir le calendrier des prochaines visites.'],
      ]),
      ctx.user.name,
    ],
  )
  for (const [index, state] of [
    [0, 'approved'],
    [2, 'prepare'],
    [3, 'sent'],
    [8, 'handed'],
    [12, 'sent'],
  ] as const) {
    await insertCoverage(
      db,
      clinicId,
      ctx.user.id,
      coverageSchema.parse({
        patientId: people[index].id,
        state,
        period: 'Semestre 1',
        kind: 'Première demande',
        form: 'S3150',
        handed: state === 'prepare' ? '' : date(-32),
        sent:
          state === 'sent' || state === 'approved'
            ? date(index === 3 ? -17 : index === 12 ? -8 : -29)
            : '',
        decision: state === 'approved' ? date(-14) : '',
      }),
    )
  }
  const closedDays = new Set(
    (
      await db.query(
        "SELECT to_char(day,'YYYY-MM-DD') AS day FROM cash_closures WHERE clinic_id=$1 AND reopened_at IS NULL",
        [clinicId],
      )
    ).rows.map((r) => r.day),
  )
  const billingVersion = (await db.query('SELECT version FROM clinics WHERE id=$1', [clinicId])).rows[0]
    .version
  for (const i of [0, 1, 2, 3, 4, 6, 9, 10, 14]) {
    const p = people[i]
    const status = i === 2 ? 'draft' : i === 14 ? 'sent' : 'accepted'
    const amount = ((i % 3) + 3) * 5000
    const when = i === 0 || i === 1 ? 0 : i % 3 === 0 ? -38 : -7
    const q = await insertQuote(
      db,
      clinicId,
      quoteSchema.parse({
        patientId: p.id,
        title: p.appliance === 'À définir' ? 'Bilan initial' : 'Suivi · ' + p.appliance,
        date: date(when - 8),
        items: [{ label: 'Prestation fictive', qty: 4, price: amount }],
        schedule: splitAmount(amount * 4, date(when), 4, 1),
        comment: 'Exemple fictif, sans valeur tarifaire.',
      }),
      status,
    )
    if ([1, 3, 4, 6, 10].includes(i)) {
      await issueInvoice(db, ctx, q, {
        version: q.version,
        patientVersion: p.version,
        clinicVersion: billingVersion,
        recipient: patientName(p),
        address: [p.address, [p.zip, p.city].filter(Boolean).join(' ')].filter(Boolean).join('\n'),
        note: '',
        performedOn: date(when),
        portions: [{ line: 0, amount: i === 4 ? amount * 4 : amount }],
      })
    }
    if (status === 'accepted' && ![9, 10].includes(i) && !closedDays.has(date(when))) {
      await recordPayment(db, clinicId, ctx.user.id, q, {
        date: date(when),
        amount: i === 4 ? amount * 4 : amount,
        method: (['Carte bancaire', 'Espèces', 'Chèque'] as PaymentMethod[])[i % 3],
        payer: 'Patient ou famille',
        memo: 'Démonstration',
      })
    }
  }
  for (const [supplier, title, category, amount, dayOffset, paid] of [
    ['Atelier Azur', 'Modèles de démonstration', 'Laboratoire', 14375, -9, true],
    ['Fournitures Démo', 'Petit matériel', 'Fournitures', 8250, -5, true],
    ['Azur Services', 'Entretien du fauteuil', 'Services', 7500, -2, false],
    ['Cabinet fictif', 'Logiciel du cabinet', 'Abonnements', 5900, 4, false],
    ['Fournitures Démo', 'Réassort du stock', 'Fournitures', 18450, 13, false],
    ['Atelier Azur', 'Travaux du mois précédent', 'Laboratoire', 18200, -37, true],
  ] as const) {
    await insertExpenses(
      db,
      ctx,
      addExpenseSchema.parse({
        expense: {
          supplier,
          title,
          category,
          amount,
          dueOn: date(dayOffset),
          memo: 'Exemple fictif, sans valeur tarifaire.',
        },
        count: category === 'Abonnements' ? 6 : 1,
        payment: paid ? { paidOn: date(dayOffset), method: 'Virement' } : null,
      }),
      true,
    )
  }
  const blocked = (
    await db.query(
      `SELECT DISTINCT to_char(day,'YYYY-MM-DD') AS day FROM visits WHERE clinic_id=$1 AND day BETWEEN $2 AND $3`,
      [clinicId, date(-62), date(10)],
    )
  ).rows
  const skip = new Set(blocked.map((r) => r.day))
  const times = [540, 585, 630, 675, 720, 840, 885, 930, 975, 1020]
  // Only fictional, in-office selections. Seeding must never create a family link.
  const palettes = ['m4556679abcc1', 'c575757575757', 'mac12caac12ca']
  for (const dayOffset of [
    0, 1, 2, 3, 4, 5, 6, 7, -1, -2, -3, -5, -6, -8, -9, -11, -13, -15, -16, -18, -20, -22, -23, -24, -26,
    -28, -29, -32, -34, -38, -39, -44, -48, -49, -52, -53, -55, -58,
  ]) {
    const day = date(dayOffset)
    if (
      skip.has(day) ||
      (dayOffset !== 0 && !settings.workdays.includes(now().plus({ days: dayOffset }).weekday))
    )
      continue
    const count = dayOffset === 0 ? 10 : dayOffset > 0 ? 4 : 1 + (Math.abs(dayOffset) % 4)
    for (let i = 0; i < count; i++) {
      const index =
        dayOffset > 0
          ? (dayOffset * 3 + i) % 10
          : dayOffset < 0
            ? (i * 3 - dayOffset) % people.length
            : i
      const status: VisitStatus =
        dayOffset < 0
          ? index === 12
            ? 'missed'
            : index === 13 && dayOffset < -7
              ? 'cancelled'
              : 'done'
          : dayOffset === 0
            ? (
                [
                  'done',
                  'seated',
                  'waiting',
                  'waiting',
                  'confirmed',
                  'confirmed',
                  'scheduled',
                  'scheduled',
                  'scheduled',
                  'scheduled',
                ] as const
              )[i]
            : i % 2
              ? 'confirmed'
              : 'scheduled'
      const slot = visitSchema.parse({
        patientId: people[index].id,
        practitionerId: i === 3 ? null : ctx.user.id,
        minute: dayOffset === 0 ? times[i] : [540, 615, 870, 960][i] + (Math.abs(dayOffset) % 3) * 15,
        day,
        length: [30, 45, 45, 30, 30][i % 5],
        chair: (i % settings.chairs) + 1,
        kind: categories[index % 6],
      })
      const visit = await insertVisit(db, clinicId, slot, status)
      if (dayOffset > 0 && i < 3 && palettes.length)
        await db.query(
          `INSERT INTO colour_wishes(clinic_id,visit_id,patient_id,day,minute,style,author_id,
            chosen_at,reviewed_at,reviewer_id)
           VALUES($1,$2,$3,$4,$5,$6,$7,clock_timestamp(),clock_timestamp(),$7)`,
          [clinicId, visit.id, slot.patientId, day, slot.minute, palettes.shift(), ctx.user.id],
        )
      if (dayOffset === 0 && [0, 1, 3, 7].includes(i)) {
        await writeOrder(
          db,
          clinicId,
          ctx.user.id,
          labSchema.parse({
            patientId: people[index].id,
            visitId: visit.id,
            product:
              i === 3 ? 'Série d’aligneurs' : i === 7 ? 'Modèle d’étude' : 'Gouttière de contention',
            reference: 'LAB-01' + (15 + i),
            supplier: i < 7 ? 'Studio Dentaire' : 'Atelier Montmartre',
            due: date(i === 3 ? -1 : 0),
            status: i === 0 ? 'delivered' : i === 3 ? 'ordered' : 'received',
          }),
        )
      }
    }
  }
  const spareDay = [8, 9, 10].find(
    (offset) =>
      !skip.has(date(offset)) && settings.workdays.includes(now().plus({ days: offset }).weekday),
  )
  if (spareDay && settings.open <= 16 && settings.close >= 17) {
    await insertVisit(
      db,
      clinicId,
      visitSchema.parse({
        patientId: people[8].id,
        minute: 960,
        length: 40,
        chair: 1,
        kind: 'Contrôle',
        day: date(spareDay),
        practitionerId: ctx.user.id,
      }),
      'cancelled',
    )
  }
  // Distribution of arrival times in the fictitious history only.
  await db.query(
    `WITH history AS (
      SELECT v.id, ((v.day::timestamp + v.minute*interval '1 minute') AT TIME ZONE 'Europe/Paris') AS start,
        (2+mod(v.minute+v.chair+extract(day from v.day)::int,10))*interval '1 minute' AS waiting,
        v.length*interval '1 minute' AS duration
      FROM visits v JOIN patients p ON p.clinic_id=v.clinic_id AND p.id=v.patient_id
      WHERE v.clinic_id=$1 AND p.is_example AND v.day<$2 AND v.status='done'
    ) UPDATE visits v SET arrived_at=h.start-h.waiting,started_at=h.start,ended_at=h.start+h.duration
      FROM history h WHERE h.id=v.id AND v.clinic_id=$1`,
    [clinicId, today()],
  )
  await writeOrder(
    db,
    clinicId,
    ctx.user.id,
    labSchema.parse({
      patientId: people[8].id,
      product: 'Gouttière de contention',
      reference: 'LAB-0126',
      supplier: 'Studio Dentaire',
      due: date(8),
      status: 'planned',
    }),
  )
  await db.query('DELETE FROM supplies WHERE clinic_id=$1 AND is_example', [clinicId])
  await db.query(
    'DELETE FROM inventory_counts c WHERE c.clinic_id=$1 AND NOT EXISTS(SELECT 1 FROM counted_supplies i WHERE i.clinic_id=$1 AND i.count_id=c.id)',
    [clinicId],
  )
  for (const [label, lot, location, minimum, qty, expiry, unit] of [
    ['Boîtes de rangement', 'BR-150', 'Accueil', 12, 9, 0, 'unités'],
    ['Gants taille M', 'GM-442', 'Réserve', 5, 18, 240, 'boîtes'],
    ['Masques', 'M-024', 'Réserve', 4, 8, 19, 'boîtes'],
    ['Miroirs de poche', 'MP-173', 'Salle 1', 10, 35, 0, 'unités'],
  ] as const) {
    await addSupply(
      db,
      clinicId,
      ctx.user.id,
      stockSchema.parse({
        label,
        lot,
        location,
        minimum,
        unit,
        code: lot.split('-')[0],
        supplier: 'Fournitures Démo',
        expiry: expiry ? date(expiry) : '',
      }),
      qty,
      true,
    )
  }
  for (const [index, title, category, offset] of [
    [10, 'Confirmer le contrôle de contention', 'Rappel', -1],
    [3, 'Vérifier la réception des aligneurs', 'Laboratoire', 0],
    [12, 'Proposer un créneau après 16 h', 'Liste d’attente', 0],
    [0, 'Préparer le compte rendu du bilan', 'Courrier', 1],
    [4, 'Compléter les coordonnées du responsable', 'Administratif', 3],
    [1, 'Réceptionner le dispositif', 'Laboratoire', 0],
    [9, 'Préparer le dossier de première visite', 'Administratif', 1],
  ] as const) {
    const inserted = await insertTask(
      db,
      clinicId,
      taskSchema.parse({
        patientId: people[index].id,
        title,
        category,
        dueOn: date(offset),
        urgent: offset < 0,
        availability:
          category === 'Liste d’attente'
            ? { kind: 'Contrôle', length: 20, earliest: 960, latest: 1140, days: [1, 2, 3, 4, 5] }
            : null,
        assigneeId: offset === 0 ? ctx.user.id : null,
      }),
    )
    if (index === 3 || index === 0 || index === 1 || index === 9)
      await db.query(
        'UPDATE tasks SET started_at=now(),done_at=CASE WHEN $3 THEN now() END,assignee_id=$4 WHERE clinic_id=$1 AND id=$2',
        [clinicId, inserted.id, index === 1 || index === 9, ctx.user.id],
      )
  }
  await audit(db, ctx, 'Exemples chargés le ' + today())
}

examplesRouter.post('/examples', async (req, res) => {
  requireOwner(req)
  await transaction((db) => insertExamples(db, req.ctx))
  res.status(201).json({ count: names.length })
})
examplesRouter.delete('/examples', async (req, res) => {
  requireOwner(req)
  await transaction(async (db) => {
    await scheduleLock(db, req.ctx.clinicId)
    await reopenAfterDeletion(db, req.ctx)
    await db.query('DELETE FROM patients WHERE clinic_id=$1 AND is_example', [req.ctx.clinicId])
    await db.query(
      `DELETE FROM correspondents c WHERE c.clinic_id=$1 AND c.is_example
      AND NOT EXISTS(SELECT 1 FROM patients p WHERE p.clinic_id=c.clinic_id AND p.referrer_id=c.id) AND NOT EXISTS(SELECT 1 FROM letters l WHERE l.clinic_id=c.clinic_id AND l.contact_id=c.id)`,
      [req.ctx.clinicId],
    )
    await db.query('DELETE FROM supplies WHERE clinic_id=$1 AND is_example', [req.ctx.clinicId])
    await db.query(
      'DELETE FROM inventory_counts c WHERE c.clinic_id=$1 AND NOT EXISTS(SELECT 1 FROM counted_supplies i WHERE i.clinic_id=$1 AND i.count_id=c.id)',
      [req.ctx.clinicId],
    )
    await db.query('DELETE FROM expenses WHERE clinic_id=$1 AND is_example', [req.ctx.clinicId])
    await audit(db, req.ctx, 'Exemples retirés')
  })
  res.json({ ok: true })
})
