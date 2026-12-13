import { createHash, randomBytes } from 'node:crypto'
import { Router, json } from 'express'
import { rateLimit } from 'express-rate-limit'
import type { PoolClient } from 'pg'
import { z } from 'zod'
import { pool, transaction } from '../db.ts'
import { HttpError } from '../http.ts'
import { subscribeScene } from '../relaySignal.ts'
import {
  nextScene,
  relayActions,
  type Child,
  type RelayStep,
  type RelayView,
  type RelaySide,
} from '../../shared/relay.ts'

// Separate from both the app and the actual family portal. No name, date,
// free text, clinic ID, appointment ID or account cookie enters the scenario.
const hash = (value: string) => createHash('sha256').update(value).digest()
const random = () => randomBytes(24).toString('base64url')
const handle = z.string().regex(/^[A-Za-z0-9_-]{32}$/)
const keySchema = z.object({ key: handle }).strict()
const revision = z.number().int().min(0).max(2147483647)
const readSchema = keySchema.extend({ revision: revision.optional() }).strict()
const moveSchema = keySchema.extend({ revision, action: z.enum(relayActions) }).strict()
const bit = z.union([z.literal(0), z.literal(1)])
const phases = ['confirmed', 'today', 'waiting', 'called'] as const
const sceneSchema = z
  .object({
    child: bit,
    slot: bit,
    visits: z.tuple([z.enum(['asked', ...phases]), z.enum(['offered', ...phases])]),
  })
  .strict()
type Board = {
  id: string
  child: Child
  slot: 0 | 1
  jade: RelayStep
  zoe: RelayStep
  revision: number
  paired: boolean
  remaining: number
}
function view(row: Board): RelayView {
  return {
    scene: { child: row.child, visits: [row.jade, row.zoe], slot: row.slot },
    revision: row.revision,
    paired: row.paired,
    remaining: Math.max(0, row.remaining),
  }
}
function quota(limit: number) {
  return rateLimit({
    windowMs: 60_000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Patientez quelques instants avant de reprendre la démo.' },
  })
}
const publicFields = `id,child,slot,jade,zoe,revision, family_hash IS NOT NULL AS paired,
 ceil(extract(epoch FROM expires_at-clock_timestamp())*1000)::integer AS remaining`
const closed = () => new HttpError(410, 'La scène à deux est terminée.')
async function read(key: Buffer, db?: PoolClient) {
  const {
    rows: [row],
  } = await (db ?? pool).query<Board & { side: RelaySide }>(
    `SELECT ${publicFields}, CASE WHEN desk_hash=$1 THEN 'desk' ELSE 'family' END AS side
     FROM demo_family_scenes WHERE (desk_hash=$1 OR family_hash=$1)
     AND expires_at>clock_timestamp() ${db ? 'FOR UPDATE' : ''}`,
    [key],
  )
  if (!row || row.remaining <= 0) throw closed()
  return row
}

export const relayPublic = Router()
relayPublic.use(json({ limit: '1kb' }))
relayPublic.post('/open', quota(12), async (req, res) => {
  const scene = sceneSchema.parse(req.body)
  const key = random(),
    code = random()
  const {
    rows: [row],
  } = await pool.query<Board>(
    `INSERT INTO demo_family_scenes (desk_hash,invite_hash,child,slot,jade,zoe)
    VALUES ($1,$2,$3,$4,$5,$6) RETURNING ${publicFields}`,
    [hash(key), hash(code), scene.child, scene.slot, ...scene.visits],
  )
  res.json({ key, code, view: view(row) })
})

relayPublic.post('/join', quota(30), async (req, res) => {
  const { code } = z.object({ code: handle }).strict().parse(req.body)
  const key = random()
  const {
    rows: [row],
  } = await pool.query<Board>(
    `UPDATE demo_family_scenes SET invite_hash=NULL, family_hash=$2, revision=revision+1
     WHERE invite_hash=$1 AND expires_at>clock_timestamp() RETURNING ${publicFields}`,
    [hash(code), hash(key)],
  )
  if (!row)
    throw new HttpError(
      410,
      'Ce code a déjà servi ou a expiré. Demandez un nouveau code à l’écran de réception.',
    )
  res.json({ key, view: view(row) })
})

relayPublic.post('/read', quota(200), async (req, res) => {
  const data = readSchema.parse(req.body)
  const key = hash(data.key)
  let current = await read(key)
  if (data.revision === current.revision) {
    const watcher = subscribeScene(current.id, current.remaining, res)
    if (!watcher) throw new HttpError(429, 'Cette scène est déjà ouverte.')
    try {
      // Close the race between the first SELECT and subscribing to its wakeup.
      current = await read(key)
      if (current.revision === data.revision) {
        await watcher.next
        if (res.destroyed) return
        current = await read(key)
      }
    } finally {
      watcher.stop()
    }
  }
  res.json(view(current))
})

relayPublic.post('/move', quota(120), async (req, res) => {
  const { key, revision, action } = moveSchema.parse(req.body)
  const outcome = await transaction(async (db) => {
    const current = await read(hash(key), db)
    if (!current.paired || current.revision !== revision) return { view: view(current), accepted: false }
    const scene = nextScene(view(current).scene, action, current.side)
    if (!scene) return { view: view(current), accepted: false }
    const {
      rows: [row],
    } = await db.query<Board>(
      `UPDATE demo_family_scenes SET child=$2,slot=$3,jade=$4,zoe=$5,revision=revision+1
        WHERE id=$1 AND expires_at>clock_timestamp() RETURNING ${publicFields}`,
      [current.id, scene.child, scene.slot, ...scene.visits],
    )
    if (!row) throw closed()
    return { view: view(row), accepted: true }
  })
  res.json(outcome)
})

relayPublic.post('/end', quota(40), async (req, res) => {
  const { key } = keySchema.parse(req.body)
  await pool.query('DELETE FROM demo_family_scenes WHERE desk_hash=$1 OR family_hash=$1', [hash(key)])
  res.status(204).end()
})

export async function purgeScenes() {
  await pool.query('DELETE FROM demo_family_scenes WHERE expires_at<=now()')
}
