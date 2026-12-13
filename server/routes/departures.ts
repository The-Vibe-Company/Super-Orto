import { Router } from 'express'
import { briefDay } from '../../shared/briefing.ts'
import { now, today } from '../../shared/dates.ts'
import { idSchema } from '../../shared/models.ts'
import { taskSchema } from '../../shared/planning.ts'
import {
  canChangeDeparture,
  departureActions,
  departureChange,
  departureMinutes,
  departureReview,
  departureState,
  followUpTitle,
  sameReview,
  type Departure,
} from '../../shared/departures.ts'
import { pool, transaction } from '../db.ts'
import { dueOnDate } from '../due.ts'
import { absent, audit, conflict, HttpError } from '../http.ts'
import { insertTask, scheduleLock } from './planning.ts'

export const departuresRouter = Router({ mergeParams: true })

// Follow only physical checkouts. Imported historical appointments have
// no end timestamp. A new completion never inherits a prior visit's lock.
const departures = `
SELECT v.id AS "visitId",v.version AS "visitVersion",v.patient_id AS "patientId",p.version AS "patientVersion",
 e.id AS previous,e.action,e.created_at AS "createdAt",u.name AS author,m.user_id AS "authorId",e.expires_at AS "expiresAt",
 to_char(e.next_day,'YYYY-MM-DD') AS "nextDay",e.next_minute AS "nextMinute",e.due::float8 AS due,
 to_char(e.reminder_on,'YYYY-MM-DD') AS "reminderOn",pending.id AS "openTaskId"
FROM visits v
JOIN patients p ON p.clinic_id=v.clinic_id AND p.id=v.patient_id
LEFT JOIN LATERAL (
 SELECT * FROM departure_events d WHERE d.clinic_id=v.clinic_id AND d.visit_id=v.id AND d.patient_id=v.patient_id
 AND d.visit_version=v.version ORDER BY d.seq DESC LIMIT 1
) e ON true
LEFT JOIN "user" u ON u.id=e.author_id
LEFT JOIN clinic_members m ON m.clinic_id=v.clinic_id AND m.user_id=e.author_id
LEFT JOIN LATERAL (
 SELECT t.id FROM departure_events d
 JOIN tasks t ON t.clinic_id=d.clinic_id AND t.patient_id=d.patient_id AND t.id=d.task_id
 WHERE d.clinic_id=v.clinic_id AND d.visit_id=v.id AND d.patient_id=v.patient_id
 AND d.visit_version=v.version AND t.done_at IS NULL ORDER BY d.seq DESC LIMIT 1
) pending ON true
WHERE v.clinic_id=$1 AND v.status='done' AND v.ended_at IS NOT NULL AND p.archived_at IS NULL
 AND v.day<=$2`

departuresRouter.get('/departures', async (req, res) => {
  const day = briefDay.parse(req.query.date)
  const { rows } = await pool.query<Departure>(departures + ' AND v.day=$3 ORDER BY v.ended_at,v.id', [
    req.ctx.clinicId,
    today(),
    day,
  ])
  res.json(rows)
})

type Next = { id: string; version: number; day: string; minute: number }
departuresRouter.post('/visits/:id/departure', async (req, res) => {
  const { clinicId } = req.ctx
  const userId = req.actor.id
  const id = idSchema.parse(req.params.id)
  const change = departureChange.parse(req.body)
  const result = await transaction(async (db) => {
    // Booking, payment and checkout all take the clinic lock first. Reject
    // any change since the agent reviewed the next slot and the balance.
    await scheduleLock(db, clinicId)
    const stamp = now(),
      day = stamp.toISODate()!
    const {
      rows: [current],
    } = await db.query<Departure>(departures + ' AND v.id=$3 FOR UPDATE OF v,p', [clinicId, day, id])
    if (!current) throw absent()
    if (change.visitVersion !== current.visitVersion || change.previous !== current.previous)
      throw conflict()
    const state = departureState(current, userId)
    if (!canChangeDeparture(change.action, state)) {
      if (state === 'busy')
        throw new HttpError(409, 'Un autre membre de l’équipe s’occupe de ce départ.')
      throw conflict()
    }
    let due: number | null = null,
      next: Next | undefined,
      reminderOn: string | null = null,
      taskId: string | null = null
    if (change.action === 'finish') {
      const {
        rows: [visit],
      } = await db.query<Next>(
        `
       SELECT id,version,to_char(day,'YYYY-MM-DD') AS day,minute FROM visits
       WHERE clinic_id=$1 AND patient_id=$2 AND status IN ('scheduled','confirmed')
         AND (day>$3 OR (day=$3 AND minute>$4))
       ORDER BY day,minute,id LIMIT 1`,
        [clinicId, current.patientId, day, stamp.hour * 60 + stamp.minute],
      )
      next = visit
      const {
        rows: [balance],
      } = await db.query<{ due: number }>(
        `
       SELECT coalesce(sum(${dueOnDate}),0)::float8 AS due
       FROM quotes q WHERE q.clinic_id=$1 AND q.patient_id=$3 AND q.status='accepted'`,
        [clinicId, day, current.patientId],
      )
      due = balance.due
      const review = departureReview(current.patientVersion, next, due)
      if (!sameReview(change.review, review))
        throw new HttpError(
          409,
          'Le dossier, le prochain rendez-vous ou le montant à vérifier a changé. Relisez le départ.',
        )
      reminderOn = change.reminderOn
      if (reminderOn) {
        if (current.openTaskId) throw new HttpError(409, 'Un rappel de ce départ est encore ouvert.')
        const title = followUpTitle(review)
        if (!title) throw new HttpError(422, 'Aucun rappel à créer pour ce départ.')
        const task = await insertTask(
          db,
          clinicId,
          taskSchema.parse({
            patientId: current.patientId,
            category: 'Rappel',
            title,
            dueOn: reminderOn,
          }),
        )
        taskId = task.id
        await audit(db, req.ctx, 'Rappel créé au départ', current.patientId)
      }
    }
    const {
      rows: [created],
    } = await db.query(
      `
     INSERT INTO departure_events(clinic_id,visit_id,patient_id,visit_version,action,author_id,expires_at,
       next_day,next_minute,due,reminder_on,task_id)
     VALUES($1,$2,$3,$4,$5,$6,CASE WHEN $5='take' THEN clock_timestamp()+$7*interval '1 minute' END,
       $8,$9,$10,$11,$12)
     RETURNING id`,
      [
        clinicId,
        id,
        current.patientId,
        current.visitVersion,
        change.action,
        userId,
        departureMinutes,
        next?.day ?? null,
        next?.minute ?? null,
        due,
        reminderOn,
        taskId,
      ],
    )
    await audit(db, req.ctx, departureActions[change.action], current.patientId)
    return { ...created, taskId }
  })
  res.status(201).json(result)
})
