import type { Request, RequestHandler, ErrorRequestHandler } from 'express'
import { fromNodeHeaders } from 'better-auth/node'
import type { PoolClient } from 'pg'
import { z } from 'zod'
import { auth, appUrl } from './auth.ts'
import { pool } from './db.ts'
import { guestHours, idSchema, type Account, type Role } from '../shared/models.ts'

export type Context = { user: Account; clinicId: string; role: Role }
declare global {
  namespace Express {
    interface Request {
      actor: Account
      sessionId: string
      ctx: Context
    }
  }
}
export class HttpError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}
export const absent = () => new HttpError(404, 'Élément introuvable dans ce cabinet.')
export const conflict = () =>
  new HttpError(409, 'Modification enregistrée ailleurs. Rechargez la fiche avant de réessayer.')
export function requireOwner(req: Request) {
  if (req.ctx.role !== 'owner')
    throw new HttpError(403, 'Cette action est réservée au responsable du cabinet.')
}
export function requirePractitioner(req: Request) {
  if (req.ctx.role === 'assistant') throw new HttpError(403, 'Cette action est réservée aux praticiens.')
}

export const sameOrigin: RequestHandler = (req, res, next) => {
  res.set('Cache-Control', 'private, no-store')
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    if (req.get('Origin') !== appUrl || req.get('Sec-Fetch-Site') === 'cross-site')
      throw new HttpError(403, 'Origine non autorisée.')
    if (!req.is('application/json') && !req.is('application/octet-stream'))
      throw new HttpError(415, 'Format de requête inconnu.')
  }
  next()
}
export const loggedIn: RequestHandler = async (req, res, next) => {
  const { headers, response: session } = await auth.api.getSession({
    headers: fromNodeHeaders(req.headers),
    returnHeaders: true,
  })
  for (const cookie of headers.getSetCookie()) res.append('Set-Cookie', cookie)
  if (!session) throw new HttpError(401, 'Veuillez vous reconnecter.')
  const { id, name, email, emailVerified } = session.user
  req.sessionId = session.session.id
  if (session.user.isAnonymous) {
    const until = new Date(session.user.createdAt.getTime() + guestHours * 3600000)
    if (Date.now() >= until.getTime()) throw new HttpError(401, 'Votre démonstration a pris fin.')
    req.actor = { id, name, email: '', emailVerified: false, demoUntil: until.toISOString() }
  } else
    req.actor = { id, name, email, emailVerified, twoFactorEnabled: !!session.user.twoFactorEnabled }
  next()
}
export const inClinic: RequestHandler = async (req, _res, next) => {
  const clinicId = idSchema.parse(req.params.clinicId)
  const { rows } = await pool.query(
    'SELECT role FROM clinic_members WHERE user_id=$1 AND clinic_id=$2',
    [req.actor.id, clinicId],
  )
  if (!rows[0]) throw absent()
  req.ctx = { user: req.actor, clinicId, role: rows[0].role }
  next()
}
export async function audit(
  db: PoolClient,
  ctx: Context,
  action: string,
  patientId: string | null = null,
) {
  await db.query('INSERT INTO events(clinic_id,actor_id,action,patient_id) VALUES ($1,$2,$3,$4)', [
    ctx.clinicId,
    ctx.user.id,
    action,
    patientId,
  ])
}
export const errors: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof HttpError) {
    res.status(error.status).json({ error: error.message })
    return
  }
  if (error instanceof z.ZodError) {
    const issue = error.issues[0]
    const message =
      issue?.code === 'custom'
        ? issue.message
        : 'Champ invalide. Vérifiez le format et la longueur des informations.'
    res.status(422).json({ error: message, field: issue?.path[0] })
    return
  }
  if (error.type === 'entity.too.large') {
    res.status(413).json({ error: 'Ce fichier est trop volumineux.' })
    return
  }
  if (error.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Format de requête incorrect.' })
    return
  }
  if (error.code === '23505' || error.code === '40001') {
    res.status(409).json({ error: 'Conflit de modification. Actualisez la page.' })
    return
  }
  console.error('Erreur serveur', error.name, error.code || 'internal')
  res.status(500).json({ error: 'Impossible d’effectuer cette opération pour le moment. Réessayez.' })
}
