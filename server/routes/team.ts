import { Router, type Request } from 'express'
import { z } from 'zod'
import { appUrl } from '../auth.ts'
import { audit, absent, conflict, HttpError, requireOwner } from '../http.ts'
import { pool, transaction } from '../db.ts'
import { sendMail, mailAvailable } from '../mail.ts'
import { idSchema, roles } from '../../shared/models.ts'
import { colleagueRole, inviteSchema } from '../../shared/team.ts'
import { today } from '../../shared/dates.ts'
import { scheduleLock } from './planning.ts'

export const teamRouter = Router({ mergeParams: true })
export const invitationsRouter = Router()
const fields = 'id,email,role,expires_at AS "expiresAt"'
const available = 'closed_at IS NULL AND expires_at>now()'
function verified(req: Request) {
  if (!req.actor.emailVerified)
    throw new HttpError(403, 'Confirmez votre adresse e-mail pour collaborer avec une équipe.')
}

// An invitation ID is a reference. Only the authenticated, verified recipient may see or accept it.
invitationsRouter.get('/invitations', async (req, res) => {
  if (!req.actor.emailVerified) {
    res.json([])
    return
  }
  const { rows } = await pool.query(
    `SELECT i.id,i.role,i.expires_at AS "expiresAt",i.clinic_id AS "clinicId",c.name AS "clinicName"
  FROM invitations i JOIN clinics c ON c.id=i.clinic_id
  WHERE i.email=lower($1) AND ${available} ORDER BY i.issued_at DESC`,
    [req.actor.email],
  )
  res.json(rows)
})
invitationsRouter.post('/invitations/:id/accept', async (req, res) => {
  verified(req)
  const id = idSchema.parse(req.params.id)
  const result = await transaction(async (db) => {
    const params = [id, req.actor.email]
    const { rows } = await db.query(
      'SELECT clinic_id FROM invitations WHERE id=$1 AND email=lower($2) AND ' + available,
      params,
    )
    const clinicId = rows[0]?.clinic_id
    if (!clinicId) throw new HttpError(404, 'Invitation introuvable, expirée ou déjà utilisée.')
    await scheduleLock(db, clinicId)
    const close = await db.query(
      'UPDATE invitations SET closed_at=now() WHERE id=$1 AND email=lower($2) AND ' +
        available +
        ' RETURNING role',
      params,
    )
    if (!close.rowCount) throw conflict()
    const role = close.rows[0].role
    await db.query('INSERT INTO clinic_members (clinic_id,user_id,role) VALUES($1,$2,$3)', [
      clinicId,
      req.actor.id,
      role,
    ])
    await audit(
      db,
      { user: req.actor, clinicId, role },
      'Invitation acceptée · ' + roles[colleagueRole.parse(role)],
    )
    return { id: clinicId }
  })
  res.json(result)
})
invitationsRouter.delete('/invitations/:id', async (req, res) => {
  verified(req)
  const result = await pool.query(
    'UPDATE invitations SET closed_at=now() WHERE id=$1 AND email=lower($2) AND ' + available,
    [idSchema.parse(req.params.id), req.actor.email],
  )
  if (!result.rowCount) throw absent()
  res.json({ ok: true })
})
teamRouter.get('/invitations', async (req, res) => {
  requireOwner(req)
  const { rows } = await pool.query(
    'SELECT ' +
      fields +
      ' FROM invitations WHERE clinic_id=$1 AND ' +
      available +
      ' ORDER BY issued_at DESC',
    [req.ctx.clinicId],
  )
  res.json(rows)
})
teamRouter.post('/invitations', async (req, res) => {
  requireOwner(req)
  verified(req)
  const { email, role, send } = inviteSchema.parse(req.body)
  const { clinicId } = req.ctx
  if (send && !mailAvailable)
    throw new HttpError(422, 'Envoi par e-mail indisponible. Vous pouvez générer un lien.')
  const invitation = await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    const count = await db.query(
      "SELECT count(*)::int AS n FROM invitations WHERE clinic_id=$1 AND issued_at>now()-interval '24 hours'",
      [clinicId],
    )
    if (count.rows[0].n >= 20) throw new HttpError(429, 'Limite de 20 invitations par jour atteinte.')
    const params = [clinicId, email]
    const member = await db.query(
      'SELECT 1 FROM clinic_members m JOIN "user" u ON u.id=m.user_id WHERE m.clinic_id=$1 AND lower(u.email)=$2',
      params,
    )
    if (member.rowCount) throw new HttpError(409, 'Cette adresse fait déjà partie du cabinet.')
    await db.query(
      'UPDATE invitations SET closed_at=now() WHERE clinic_id=$1 AND email=$2 AND closed_at IS NULL AND expires_at<=now()',
      params,
    )
    const pending = await db.query(
      'SELECT 1 FROM invitations WHERE clinic_id=$1 AND email=$2 AND ' + available,
      params,
    )
    if (pending.rowCount)
      throw new HttpError(
        409,
        'Une invitation est déjà en cours. Copiez le lien ou annulez-la pour recommencer.',
      )
    const created = await db.query(
      'INSERT INTO invitations(clinic_id,email,role) VALUES($1,$2,$3) RETURNING ' + fields,
      [...params, role],
    )
    await audit(db, req.ctx, 'Invitation créée · ' + roles[role])
    return created.rows[0]
  })
  const sent = send && (await sendMail('invite', email, appUrl + '/invitation/' + invitation.id))
  res.status(201).json({ invitation, sent })
})
teamRouter.delete('/invitations/:id', async (req, res) => {
  requireOwner(req)
  await transaction(async (db) => {
    const result = await db.query(
      'UPDATE invitations SET closed_at=now() WHERE id=$1 AND clinic_id=$2 AND closed_at IS NULL',
      [idSchema.parse(req.params.id), req.ctx.clinicId],
    )
    if (!result.rowCount) throw absent()
    await audit(db, req.ctx, 'Invitation annulée')
  })
  res.json({ ok: true })
})
const manageSchema = z
  .object({
    userId: z.string().min(1).max(128),
    previous: colleagueRole,
    role: colleagueRole.nullable(),
  })
  .strict()
teamRouter.patch('/members', async (req, res) => {
  const { userId, previous, role } = manageSchema.parse(req.body)
  const { clinicId } = req.ctx
  if (role !== null || userId !== req.actor.id) requireOwner(req)
  await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    const values = [clinicId, userId, previous]
    const changed = role
      ? await db.query(
          'UPDATE clinic_members SET role=$4 WHERE clinic_id=$1 AND user_id=$2 AND role=$3',
          [...values, role],
        )
      : await db.query(
          'DELETE FROM clinic_members WHERE clinic_id=$1 AND user_id=$2 AND role=$3',
          values,
        )
    if (!changed.rowCount) throw conflict()
    if (role !== 'practitioner')
      await db.query(
        `UPDATE visits SET practitioner_id=NULL,version=version+1,updated_at=now()
      WHERE clinic_id=$1 AND practitioner_id=$2 AND day>=$3 AND status NOT IN ('cancelled','missed','done')`,
        [clinicId, userId, today()],
      )
    if (!role)
      await db.query(
        'UPDATE tasks SET assignee_id=NULL,version=version+1 WHERE clinic_id=$1 AND assignee_id=$2 AND done_at IS NULL',
        [clinicId, userId],
      )
    await audit(db, req.ctx, role ? 'Accès modifié · ' + roles[role] : 'Accès au cabinet retiré')
  })
  res.json({ ok: true })
})
