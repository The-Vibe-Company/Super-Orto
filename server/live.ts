import { Router, type Response } from 'express'
import { Client } from 'pg'
import { pool } from './db.ts'
import type { Context } from './http.ts'
import { endScenes, wakeScene } from './relaySignal.ts'

type Subscription = { res: Response; userId: string; role: Context['role'] }
const streams = new Map<string, Set<Subscription>>()
let listener: Client | undefined
let stopped = false
let online = false
let reconnect: NodeJS.Timeout | undefined

function emit(client: Subscription, type: string) {
  const { res } = client
  if (res.destroyed || res.writableEnded) return
  if (res.writableLength > 32768) {
    res.end()
    return
  }
  res.write('event: ' + type + '\ndata: {}\n\n')
}
function endStreams() {
  for (const group of streams.values()) for (const client of group) client.res.end()
}
async function notify(id: string) {
  const group = streams.get(id)
  if (!group?.size) return
  try {
    const { rows } = await pool.query('SELECT user_id,role FROM clinic_members WHERE clinic_id=$1', [id])
    const members = new Map(rows.map((r) => [r.user_id, r.role]))
    for (const client of group) {
      if (members.get(client.userId) !== client.role) {
        emit(client, 'permissions')
        client.res.end()
      } else emit(client, 'change')
    }
  } catch {
    for (const client of group) client.res.end()
  }
}
// One dedicated LISTEN connection per process, shared by every active clinic.
export function listenForActivity() {
  if (stopped || listener) return
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 8000,
    keepAlive: true,
  })
  listener = client
  function disconnect() {
    if (stopped || listener !== client) return
    listener = undefined
    online = false
    endStreams()
    endScenes()
    void client.end().catch(() => {})
    reconnect = setTimeout(listenForActivity, 4000)
    reconnect.unref()
  }
  client.on('error', disconnect)
  client.on('end', disconnect)
  client.on('notification', (n) => {
    if (n.channel === 'super_orto_updates' && n.payload) void notify(n.payload)
    if (n.channel === 'super_orto_demo_family' && n.payload) wakeScene(n.payload)
  })
  void client
    .connect()
    .then(() => client.query('LISTEN super_orto_updates; LISTEN super_orto_demo_family'))
    .then(() => {
      if (!stopped && client === listener) online = true
    })
    .catch(disconnect)
}
export function stopActivity() {
  stopped = true
  online = false
  clearTimeout(reconnect)
  endStreams()
  endScenes()
  void listener?.end().catch(() => {})
}

export const liveRouter = Router({ mergeParams: true })
liveRouter.get('/updates', (req, res) => {
  const { clinicId, user, role } = req.ctx
  res.status(200).set({
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'private, no-store, no-transform',
    'X-Accel-Buffering': 'no',
  })
  res.flushHeaders()
  res.write('retry: 4000\n\n')
  if (!online) {
    res.end()
    return
  }
  const group = streams.get(clinicId) ?? new Set<Subscription>()
  streams.set(clinicId, group)
  const client = { res, userId: user.id, role }
  group.add(client)
  emit(client, 'ready')
  const pulse = setInterval(() => emit(client, 'heartbeat'), 20_000)
  const lifetime = Math.min(
    240_000,
    user.demoUntil ? Math.max(1, Date.parse(user.demoUntil) - Date.now()) : Infinity,
  )
  const renew = setTimeout(() => res.end(), lifetime)
  res.once('close', () => {
    clearInterval(pulse)
    clearTimeout(renew)
    group.delete(client)
    if (!group.size) streams.delete(clinicId)
  })
})
