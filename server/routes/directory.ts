import { Router } from 'express'
import { z } from 'zod'
import type { PoolClient } from 'pg'
import { contactSchema, lookup, type ContactInfo, type Contact } from '../../shared/directory.ts'
import { idSchema, versionSchema } from '../../shared/models.ts'
import { pool, transaction } from '../db.ts'
import { audit, conflict, HttpError, requireOwner } from '../http.ts'
import { scheduleLock } from './planning.ts'

export const directoryRouter = Router({ mergeParams: true })
const fields = 'id,version,data,is_example AS "isExample",archived_at AS "archivedAt"'
type Row = Omit<Contact, keyof ContactInfo> & { data: ContactInfo }
function contact({ data, ...row }: Row): Contact {
  return { ...data, ...row }
}
async function unique(db: PoolClient, clinicId: string, key: string, exclude?: string) {
  const { rowCount } = await db.query(
    'SELECT 1 FROM correspondents WHERE clinic_id=$1 AND lookup=$2 AND archived_at IS NULL AND id IS DISTINCT FROM $3',
    [clinicId, key, exclude ?? null],
  )
  if (rowCount)
    throw new HttpError(
      409,
      'Ces coordonnées existent déjà dans l’annuaire. Précisez le cabinet ou l’adresse e-mail en cas d’homonymie.',
    )
}
export async function insertContact(
  db: PoolClient,
  clinicId: string,
  input: ContactInfo,
  example = false,
): Promise<Contact> {
  const key = lookup(input)
  await unique(db, clinicId, key)
  const { rows } = await db.query<Row>(
    `INSERT INTO correspondents(clinic_id,data,lookup,is_example) VALUES($1,$2,$3,$4) RETURNING ${fields}`,
    [clinicId, input, key, example],
  )
  return contact(rows[0])
}
export async function readContact(db: PoolClient, clinicId: string, id: string, allowArchived = false) {
  const { rows } = await db.query<Row>(
    'SELECT ' +
      fields +
      ' FROM correspondents WHERE clinic_id=$1 AND id=$2 AND ($3 OR archived_at IS NULL) FOR SHARE',
    [clinicId, id, allowArchived],
  )
  if (!rows[0]) throw new HttpError(409, 'Correspondant indisponible. Actualisez l’annuaire du cabinet.')
  return contact(rows[0])
}
directoryRouter.get('/directory', async (req, res) => {
  const { rows } = await pool.query<Row>(
    'SELECT ' + fields + " FROM correspondents WHERE clinic_id=$1 ORDER BY data->>'name',id",
    [req.ctx.clinicId],
  )
  res.json(rows.map(contact))
})
directoryRouter.post('/directory', async (req, res) => {
  const input = contactSchema.parse(req.body)
  const result = await transaction(async (db) => {
    await scheduleLock(db, req.ctx.clinicId)
    const saved = await insertContact(db, req.ctx.clinicId, input)
    await audit(db, req.ctx, 'Correspondant ajouté à l’annuaire')
    return saved
  })
  res.status(201).json(result)
})
directoryRouter.put('/directory/:id', async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const { info, version } = z
    .object({ info: contactSchema, version: versionSchema })
    .strict()
    .parse(req.body)
  const { clinicId } = req.ctx
  const result = await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    const key = lookup(info)
    await unique(db, clinicId, key, id)
    const { rows } = await db.query<Row>(
      `UPDATE correspondents SET data=$3,lookup=$4,version=version+1,updated_at=now(),is_example=false
   WHERE clinic_id=$1 AND id=$2 AND version=$5 AND archived_at IS NULL RETURNING ${fields}`,
      [clinicId, id, info, key, version],
    )
    if (!rows[0]) throw conflict()
    const changed = await db.query(
      `UPDATE patients SET profile=jsonb_set(profile,'{referrer}',to_jsonb($3::text)),version=version+1,updated_at=now()
    WHERE clinic_id=$1 AND referrer_id=$2 AND profile->>'referrer' IS DISTINCT FROM $3::text`,
      [clinicId, id, info.name],
    )
    await audit(
      db,
      req.ctx,
      'Correspondant modifié' +
        (changed.rowCount ? ' · ' + changed.rowCount + ' dossier(s) actualisé(s)' : ''),
    )
    return contact(rows[0])
  })
  res.json(result)
})
directoryRouter.patch('/directory/:id', async (req, res) => {
  requireOwner(req)
  const id = idSchema.parse(req.params.id)
  const { version, archived } = z
    .object({ version: versionSchema, archived: z.boolean() })
    .strict()
    .parse(req.body)
  const { clinicId } = req.ctx
  await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    if (!archived) await unique(db, clinicId, lookup(await readContact(db, clinicId, id, true)), id)
    const result = await db.query(
      'UPDATE correspondents SET archived_at=CASE WHEN $3 THEN now() END,version=version+1,updated_at=now() WHERE clinic_id=$1 AND id=$2 AND version=$4 AND (archived_at IS NULL)=$3',
      [clinicId, id, archived, version],
    )
    if (!result.rowCount) throw conflict()
    await audit(db, req.ctx, archived ? 'Correspondant archivé' : 'Correspondant réactivé')
  })
  res.status(204).end()
})
directoryRouter.post('/directory/:id/patients', async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const { patientId, version } = z
    .object({ patientId: idSchema, version: versionSchema })
    .strict()
    .parse(req.body)
  const { clinicId } = req.ctx
  await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    const { name } = await readContact(db, clinicId, id)
    const result = await db.query(
      `UPDATE patients SET profile=jsonb_set(profile,'{referrer}',to_jsonb($4::text)),referrer_id=$3,version=version+1,updated_at=now()
    WHERE clinic_id=$1 AND id=$2 AND version=$5 AND archived_at IS NULL`,
      [clinicId, patientId, id, name, version],
    )
    if (!result.rowCount) throw conflict()
    await audit(db, req.ctx, 'Adresseur rattaché à partir de l’annuaire', patientId)
  })
  res.status(204).end()
})
