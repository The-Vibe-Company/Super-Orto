import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import { z } from 'zod'
import { closureDays, closureSchema } from '../../shared/calendar.ts'
import { formatDay, today } from '../../shared/dates.ts'
import { idSchema, versionSchema } from '../../shared/models.ts'
import { transaction } from '../db.ts'
import { audit, conflict, HttpError } from '../http.ts'
import { scheduleLock } from './planning.ts'

export const closuresRouter = Router({ mergeParams: true })
closuresRouter.post('/closures', async (req, res) => {
  const input = closureSchema.parse(req.body)
  const days = closureDays(input)
  const chairs = Array.from(new Set(input.chairs))
  if (!days.length) throw new HttpError(422, 'Aucun jour sélectionné sur cette période.')
  const { clinicId } = req.ctx
  const group = randomUUID()
  await transaction(async (db) => {
    const settings = await scheduleLock(db, clinicId)
    if (chairs.some((n) => n > settings.chairs))
      throw new HttpError(422, 'Vérifiez les fauteuils du cabinet.')
    const { rows } = await db.query(
      `SELECT to_char(day,'YYYY-MM-DD') AS day,chair FROM visits
     WHERE clinic_id=$1 AND day=ANY($2::date[]) AND chair=ANY($3::smallint[])
     AND status NOT IN ('cancelled','missed') AND minute<$5 AND minute+length>$4
     ORDER BY day,minute LIMIT 1`,
      [clinicId, days, chairs, input.start, input.end],
    )
    if (rows.length)
      throw new HttpError(
        409,
        'Le fauteuil ' +
          rows[0].chair +
          ' est déjà réservé le ' +
          formatDay(rows[0].day) +
          '. La période reste inchangée.',
      )
    await db.query(
      `INSERT INTO visits(clinic_id,day,chair,minute,length,kind,remark,closure_id,status)
   SELECT $1,d,c,$4,$5,'Indisponibilité',$6,$7,'scheduled' FROM unnest($2::date[]) AS d CROSS JOIN unnest($3::smallint[]) AS c`,
      [clinicId, days, chairs, input.start, input.end - input.start, input.label, group],
    )
    await audit(
      db,
      req.ctx,
      'Fermeture de ' + days.length + ' jour(s) sur ' + chairs.length + ' fauteuil(s)',
    )
  })
  res.status(201).json({ id: group, count: days.length * chairs.length })
})
closuresRouter.delete('/closures/:id', async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const { blocks } = z
    .object({
      blocks: z
        .array(z.object({ id: idSchema, version: versionSchema }))
        .min(1)
        .max(540),
    })
    .strict()
    .parse(req.body)
  const { clinicId } = req.ctx
  await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    const { rows } = await db.query(
      `UPDATE visits SET status='cancelled',version=version+1,updated_at=now()
     WHERE clinic_id=$1 AND closure_id=$2 AND patient_id IS NULL AND day>=$3 AND status='scheduled' RETURNING id,version`,
      [clinicId, id, today()],
    )
    const expected = new Map(blocks.map((b) => [b.id, b.version]))
    if (rows.length !== blocks.length || rows.some((b) => expected.get(b.id) !== b.version - 1))
      throw conflict()
    await audit(db, req.ctx, 'Fermeture levée · ' + rows.length + ' plage(s) libérée(s)')
  })
  res.status(204).end()
})
