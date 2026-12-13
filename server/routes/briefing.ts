import { Router } from 'express'
import { briefChange, briefDay, type Briefing } from '../../shared/briefing.ts'
import { idSchema } from '../../shared/models.ts'
import { reminder, type CoverageInput } from '../../shared/coverage.ts'
import { pool, transaction } from '../db.ts'
import { absent, audit, conflict } from '../http.ts'
import { scheduleLock } from './planning.ts'

export const briefingRouter = Router({ mergeParams: true })

// Only expose counts, not questionnaire answers, clinical notes or free text from the ledger.
// De-duplicate patients first. Siblings and multiple visits on one day have distinct preparations.
briefingRouter.get('/briefing', async (req, res) => {
  const date = briefDay.parse(req.query.date)
  const { rows } = await pool.query<Omit<Briefing, 'reviews'> & { requests: CoverageInput[] | null }>(
    `
  WITH agenda AS (
    SELECT id,patient_id,version FROM visits WHERE clinic_id=$1 AND day=$2 AND patient_id IS NOT NULL
      AND status NOT IN ('cancelled','missed')
  ), people AS (SELECT DISTINCT patient_id FROM agenda),
  forms AS (
    SELECT q.patient_id,count(*) FILTER (WHERE q.submitted_at IS NOT NULL)::int AS submitted,
      count(*) FILTER (WHERE q.submitted_at IS NULL AND q.expires_at>now() AND q.cancelled_at IS NULL
        AND (q.link_id IS NULL OR (m.ref IS NOT NULL AND l.revoked_at IS NULL AND l.expires_at>now())))::int AS pending
    FROM questionnaires q JOIN people p USING(patient_id)
    LEFT JOIN family_links l ON l.clinic_id=q.clinic_id AND l.id=q.link_id
    LEFT JOIN family_members m ON m.clinic_id=q.clinic_id AND m.link_id=q.link_id AND m.patient_id=q.patient_id
    WHERE q.clinic_id=$1 AND q.reviewed_at IS NULL AND ($3::boolean OR q.spec->>'clinical'='false')
    GROUP BY q.patient_id
  ), balances AS (
   SELECT q.patient_id,sum(greatest(0,
    coalesce((SELECT sum((s->>'amount')::bigint) FROM jsonb_array_elements(q.schedule) s WHERE (s->>'date')::date<=$2),0)
    -coalesce((SELECT sum(r.amount) FROM receipts r WHERE r.clinic_id=$1 AND r.quote_id=q.id),0)
   ))::float8 AS due
   FROM quotes q JOIN people p USING(patient_id) WHERE q.clinic_id=$1 AND q.status='accepted' GROUP BY q.patient_id
  ), coverage AS (
    SELECT c.patient_id,jsonb_agg(c.data) AS requests FROM coverage_requests c JOIN people p USING(patient_id)
    WHERE c.clinic_id=$1 AND c.data->>'state' NOT IN ('closed','started') GROUP BY c.patient_id
  )
  SELECT a.id,a.version AS "visitVersion",coalesce(b.version,0) AS version,b.reviewed_at AS "reviewedAt",
    u.name AS reviewer,coalesce(f.pending,0) AS pending,coalesce(f.submitted,0) AS submitted,
    coalesce(bal.due,0) AS due,c.requests,lab.missing,lab.received,
    (SELECT count(*)::int FROM family_requests r WHERE r.clinic_id=$1 AND r.patient_id=a.patient_id
     AND r.state='pending' AND (r.visit_id IS NULL OR r.visit_id=a.id)) AS family
  FROM agenda a
  LEFT JOIN visit_briefings b ON b.clinic_id=$1 AND b.visit_id=a.id LEFT JOIN "user" u ON u.id=b.reviewed_by
  LEFT JOIN forms f ON f.patient_id=a.patient_id LEFT JOIN balances bal ON bal.patient_id=a.patient_id
  LEFT JOIN coverage c ON c.patient_id=a.patient_id
  CROSS JOIN LATERAL (
     SELECT count(*) FILTER (WHERE o.status IN ('planned','ordered','retry'))::int AS missing,
       count(*) FILTER (WHERE o.status='received')::int AS received
     FROM lab_orders o WHERE o.clinic_id=$1 AND o.patient_id=a.patient_id AND o.visit_id=a.id
  ) lab`,
    [req.ctx.clinicId, date, req.ctx.role !== 'assistant'],
  )
  res.json(
    rows.map(({ requests, ...row }) => ({
      ...row,
      reviews: (requests ?? []).filter((r) => {
        const d = reminder(r)
        return d && d <= date
      }).length,
    })),
  )
})

briefingRouter.put('/visits/:id/briefing', async (req, res) => {
  const { clinicId } = req.ctx
  const visit = idSchema.parse(req.params.id)
  const { reviewed, version, visitVersion } = briefChange.parse(req.body)
  await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    const {
      rows: [current],
    } = await db.query(
      `SELECT patient_id,version,status FROM visits
      WHERE clinic_id=$1 AND id=$2 AND patient_id IS NOT NULL FOR UPDATE`,
      [clinicId, visit],
    )
    if (!current) throw absent()
    if (current.version !== visitVersion || ['cancelled', 'missed'].includes(current.status))
      throw conflict()
    if (version === 0 && !reviewed) throw conflict()
    const result =
      version === 0
        ? await db.query(
            `INSERT INTO visit_briefings(clinic_id,visit_id,reviewed_by,reviewed_at)
      VALUES($1,$2,$3,now()) ON CONFLICT DO NOTHING`,
            [clinicId, visit, req.actor.id],
          )
        : await db.query(
            `UPDATE visit_briefings SET reviewed_by=$4,reviewed_at=CASE WHEN $4::text IS NULL THEN NULL ELSE now() END,
      version=version+1 WHERE clinic_id=$1 AND visit_id=$2 AND version=$3 AND (reviewed_at IS NULL)=($4::text IS NOT NULL)`,
            [clinicId, visit, version, reviewed ? req.actor.id : null],
          )
    if (!result.rowCount) throw conflict()
    await audit(
      db,
      req.ctx,
      reviewed ? 'Briefing · rendez-vous relu' : 'Briefing · relecture à reprendre',
      current.patient_id,
    )
  })
  res.json({ ok: true })
})
