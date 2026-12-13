import { createHash } from 'node:crypto'
import { once } from 'node:events'
import type { Response } from 'express'
import type { PoolClient } from 'pg'
import { Zip, ZipDeflate, ZipPassThrough } from 'fflate'
import { csv, profileRows } from '../shared/tabular.ts'
import type { ExportSummary } from '../shared/transfer.ts'
import { today } from '../shared/dates.ts'
import { absent } from './http.ts'

// Keep the archive schema explicit. Adding a private field to a table never exports it implicitly.
type Dataset = {
  source: string
  fields: string
  where?: string
  one?: string
  spreadsheet?: boolean
}
const patient = 'patient_id=$2'
const thread = 'discussion_id IN (SELECT id FROM discussions WHERE clinic_id=$1 AND patient_id=$2)'
const datasets: Dataset[] = [
  {
    source: 'patients',
    fields:
      'id,number,source_ref,import_id,profile,version,is_example,archived_at,created_at,updated_at,referrer_id',
    one: 'id=$2',
  },
  {
    source: 'visits',
    fields:
      'id,patient_id,practitioner_id,day,minute,length,chair,kind,remark,status,arrived_at,started_at,ended_at,version,created_at,updated_at,ticket,called_at,family_arrival,closure_id,import_id,passages',
    one: patient,
    spreadsheet: true,
  },
  {
    source: 'visit_briefings',
    fields: 'visit_id,version,reviewed_by,reviewed_at',
    one: 'visit_id IN (SELECT id FROM visits WHERE clinic_id=$1 AND patient_id=$2)',
  },
  {
    source: 'departure_events',
    fields:
      'id,seq,patient_id,visit_id,visit_version,action,author_id,created_at,expires_at,next_day,next_minute,due,reminder_on,task_id',
    one: patient,
    spreadsheet: true,
  },
  {
    source: 'reminder_rules',
    fields: 'patient_id,version,paused,updated_at,author_id',
    one: patient,
  },
  {
    source: 'reminder_events',
    fields:
      'id,patient_id,kind,visit_id,quote_id,source_version,rule_version,event_day,minute,quote_number,amount,action,channel,recipient,link_id,next_on,author_id,created_at',
    one: patient,
    spreadsheet: true,
  },
  {
    source: 'contact_events',
    fields: 'id,patient_id,author_id,created_at,outcome,target,memo,resume_on,next_check,stage',
    one: patient,
    spreadsheet: true,
  },
  {
    source: 'tasks',
    fields:
      'id,patient_id,assignee_id,title,category,detail,urgent,due_on,created_at,done_at,version,availability,started_at,series_id,series_position,series_length,cadence',
    one: patient,
    spreadsheet: true,
  },
  {
    source: 'notes',
    fields: 'id,patient_id,author_id,title,body,category,date,created_at,source_author,import_id',
    one: patient,
    spreadsheet: true,
  },
  {
    source: 'care_items',
    fields:
      'id,patient_id,author_id,created_at,kind,day,data,series,done_on,done_by,withdrawn_at,withdrawn_by,version',
    one: patient,
  },
  {
    source: 'chart_entries',
    fields: 'id,patient_id,author_id,version,teeth,marking,detail,created_at',
    one: patient,
  },
  {
    source: 'patient_files',
    fields: 'id,patient_id,author_id,title,category,file_date,mime,size,version,created_at,import_id',
    one: patient,
    spreadsheet: true,
  },
  {
    source: 'photo_annotations',
    fields: 'patient_id,file_id,revision,author_id,title,notes,marks,created_at',
    one: patient,
  },
  {
    source: 'quotes',
    fields: 'id,patient_id,number,version,title,issued_on,items,schedule,comment,status,created_at',
    one: patient,
    spreadsheet: true,
  },
  {
    source: 'bills',
    fields:
      'id,patient_id,quote_id,number,author_id,issued_on,parent_id,amount,portions,snapshot,created_at',
    one: patient,
    spreadsheet: true,
  },
  {
    source: 'receipts',
    fields:
      'id,patient_id,quote_id,number,author_id,paid_on,amount,method,payer,memo,reversal_of,bundle_id,created_at',
    one: patient,
    spreadsheet: true,
  },
  {
    source: 'coverage_requests',
    fields: 'id,patient_id,author_id,version,data,created_at,updated_at',
    one: patient,
  },
  {
    source: 'lab_orders',
    fields:
      'id,patient_id,visit_id,product,supplier,reference,due,status,comment,tracking,lot,serial,version,author_id,created_at,updated_at',
    one: patient,
    spreadsheet: true,
  },
  {
    source: 'lab_changes',
    fields: 'patient_id,order_id,version,data,author_id,changed_at',
    one: patient,
  },
  {
    source: 'stock_entries',
    fields: 'id,supply_id,patient_id,author_id,delta,balance,memo,snapshot,created_at',
    one: patient,
  },
  { source: 'household_patients', fields: 'household_id,patient_id,ordinal', one: patient },
  { source: 'family_members', fields: 'link_id,patient_id,alias', one: patient },
  {
    source: 'family_requests',
    fields:
      'id,link_id,patient_id,visit_id,day,minute,kind,preference,preferred_day,state,created_at,answered_at,answered_by',
    one: patient,
  },
  {
    source: 'visit_offers',
    fields:
      'id,patient_id,link_id,task_id,task_version,choices,status,created_by,created_at,expires_at,booked_visit',
    one: patient,
  },
  {
    source: 'booking_requests',
    fields:
      'id,applicant,day,minute,length,chair,practitioner_id,state,submitted_at,decided_at,version,visit_id,patient_id',
    one: patient,
  },
  {
    source: 'colour_wishes',
    fields:
      'id,patient_id,visit_id,link_id,day,minute,style,created_at,author_id,chosen_at,reviewed_at,reviewer_id,ended_at,reason,version',
    one: patient,
  },
  {
    source: 'questionnaires',
    fields:
      'id,patient_id,link_id,spec,answers,expires_at,created_at,submitted_at,reviewed_at,reviewer,cancelled_at,version',
    one: patient,
  },
  {
    source: 'letters',
    fields:
      'id,patient_id,contact_id,info,status,approved_at,approved_by,delivered_at,answered_at,void_reason,version,updated_at,copy_id,reply_due',
    one: patient,
  },
  {
    source: 'letter_events',
    fields:
      'id,patient_id,letter_id,actor_id,kind,happened_on,channel,memo,file_id,file_title,reply_by,created_at',
    one: patient,
  },
  {
    source: 'correspondents',
    fields: 'id,data,version,is_example,archived_at,created_at,updated_at',
    one: '(id IN (SELECT referrer_id FROM patients WHERE clinic_id=$1 AND id=$2) OR id IN (SELECT contact_id FROM letters WHERE clinic_id=$1 AND patient_id=$2))',
  },
  {
    source: 'discussions',
    fields:
      'id,patient_id,author_id,target_id,subject,clinical,urgent,pinned,sequence,version,task_id,closed_at,created_at,updated_at',
    one: patient,
  },
  { source: 'remarks', fields: 'discussion_id,ordinal,body,author_id,created_at', one: thread },
  { source: 'acknowledgements', fields: 'discussion_id,user_id,latest,seen_at', one: thread },
  { source: 'events', fields: 'id::text,actor_id,patient_id,action,created_at', one: patient },
  {
    source: 'clinics',
    fields:
      'id,name,settings,next_number,next_quote,next_bill,next_payment,next_deposit,next_count,next_purchase,version,created_at',
    where: 'id=$1',
  },
  {
    source: 'clinic_members',
    fields: 'user_id,role,joined_at,schedule,(SELECT name FROM "user" WHERE id=user_id) AS name',
  },
  {
    source: 'deposits',
    fields:
      'id,number,day,method,reference,expected,status,posted_on,amount,note,cancellation,author_id,created_at,version',
    spreadsheet: true,
  },
  { source: 'deposit_items', fields: 'deposit_id,receipt_id,released', spreadsheet: true },
  { source: 'inventory_counts', fields: 'id,number,memo,author_id,created_at', spreadsheet: true },
  {
    source: 'counted_supplies',
    fields: 'count_id,supply_id,snapshot,expected,actual',
    spreadsheet: true,
  },
  {
    source: 'purchases',
    fields:
      'id,number,spec,version,author_id,created_at,ordered_at,cancelled_at,cancellation,expense_id',
    spreadsheet: true,
  },
  {
    source: 'deliveries',
    fields: 'id,purchase_id,position,amount,item,supply_id,author_id,created_at',
    spreadsheet: true,
  },
  { source: 'supplies', fields: 'id,details,quantity,version,archived,is_example' },
  {
    source: 'cash_closures',
    fields: 'id,day,author_id,expected,count,cash_count,note,created_at,reopened_at',
    spreadsheet: true,
  },
  {
    source: 'expenses',
    fields:
      'id,details,due_on,paid_on,method,series,sequence,total,created_at,author_id,voided_at,reason,is_example,version',
    spreadsheet: true,
  },
  { source: 'expense_files', fields: 'expense_id,mime,size' },
  { source: 'routine_days', fields: 'day,items,checks,template_version' },
  { source: 'routine_templates', fields: 'items,version' },
  { source: 'letter_templates', fields: 'id,name,subject,body,version' },
  { source: 'note_templates', fields: 'id,name,title,category,body,created_at' },
  { source: 'form_templates', fields: 'id,spec,version' },
  { source: 'quote_templates', fields: 'id,spec,version,archived,updated_at' },
  { source: 'import_runs', fields: 'id,kind,created_by,created_at,total' },
  { source: 'households', fields: 'id,details,version,created_at,updated_at' },
  { source: 'family_links', fields: 'id,household_id,created_by,created_at,expires_at,revoked_at' },
  { source: 'booking_pages', fields: 'published,settings,version,expires_at,updated_at' },
]

export async function overview(
  db: Pick<PoolClient, 'query'>,
  clinicId: string,
  patientId: string | null,
): Promise<ExportSummary> {
  const { rows } = await db.query(
    `WITH p AS (SELECT id,archived_at FROM patients WHERE clinic_id=$1 AND ($2::uuid IS NULL OR id=$2)), f AS (
    SELECT size FROM patient_files WHERE clinic_id=$1 AND ($2 IS NULL OR patient_id=$2)),
    bills AS (SELECT size FROM expense_files WHERE clinic_id=$1 AND $2 IS NULL)
    SELECT (SELECT count(*) FROM p)::int AS patients,
    (SELECT count(*) FROM p WHERE archived_at IS NOT NULL)::int AS archived,
    (SELECT count(*) FROM f)::int AS documents,(SELECT count(*) FROM bills)::int AS expenses,
    (COALESCE((SELECT sum(size) FROM f),0)+COALESCE((SELECT sum(size) FROM bills),0))::int AS bytes,
    (SELECT count(*) FROM visits WHERE clinic_id=$1 AND patient_id IS NOT NULL AND ($2 IS NULL OR patient_id=$2))::int AS appointments`,
    [clinicId, patientId],
  )
  if (patientId && !rows[0].patients) throw absent()
  return rows[0]
}

type Item = { name: string; bytes: number; sha256: string; records?: number }
function output(res: Response) {
  const files: Item[] = []
  const cancel = new AbortController()
  res.once('close', () => cancel.abort())
  const zip = new Zip((error, chunk) => {
    if (error) throw error
    if (!res.destroyed) res.write(chunk)
  })
  async function drain() {
    if (res.destroyed) throw new Error('Téléchargement interrompu')
    if (res.writableNeedDrain)
      await once(res, 'drain', { signal: AbortSignal.any([cancel.signal, AbortSignal.timeout(60000)]) })
  }
  function entry(name: string, binary = false) {
    const part = binary ? new ZipPassThrough(name) : new ZipDeflate(name, { level: 1 })
    zip.add(part)
    const hash = createHash('sha256')
    let bytes = 0
    return async (value: string | Buffer, end = false, records?: number) => {
      const chunk = typeof value === 'string' ? Buffer.from(value) : value
      hash.update(chunk)
      bytes += chunk.byteLength
      part.push(chunk, end)
      if (end) files.push({ name, bytes, sha256: hash.digest('hex'), records })
      await drain()
    }
  }
  return {
    files,
    entry,
    finish: () => {
      zip.end()
      res.end()
    },
    abort: () => zip.terminate(),
  }
}
type Output = ReturnType<typeof output>
async function streamTable(
  db: PoolClient,
  out: Output,
  spec: Dataset,
  keys: string[],
  spreadsheet = false,
) {
  const filter = (spec.where ?? 'clinic_id=$1') + (keys.length === 2 ? ' AND ' + spec.one : '')
  const rowsFrom = 'SELECT ' + spec.fields + ' FROM ' + spec.source + ' WHERE ' + filter
  const fields = spec.fields.split(',')
  const profile = spec.source === 'patients'
  const send = out.entry(
    (spreadsheet ? 'tableurs/' : 'donnees/') + spec.source + (spreadsheet ? '.csv' : '.json'),
  )
  await send(spreadsheet ? csv(profile ? profileRows([]) : [fields]) : '[')
  await db.query(
    'DECLARE batch NO SCROLL CURSOR FOR SELECT row_to_json(r) AS item FROM (' + rowsFrom + ') r',
    keys,
  )
  let n = 0
  for (;;) {
    const { rows } = await db.query('FETCH FORWARD 100 FROM batch')
    if (rows.length === 0) break
    const records = rows.map(({ item }) => item)
    if (!spreadsheet) await send((n ? ',\n' : '\n') + records.map((v) => JSON.stringify(v)).join(',\n'))
    else {
      const data = profile
        ? profileRows(
            records.map((r) => ({ ...r, sourceRef: r.source_ref, archived: !!r.archived_at })),
          ).slice(1)
        : records.map((r) =>
            fields.map((f) =>
              typeof r[f] === 'object' && r[f] !== null ? JSON.stringify(r[f]) : String(r[f] ?? ''),
            ),
          )
      await send('\r\n' + csv(data).slice(1))
    }
    n += rows.length
  }
  await db.query('CLOSE batch')
  await send(spreadsheet ? '\r\n' : '\n]\n', true, n)
}

async function originals(db: PoolClient, out: Output, keys: string[]) {
  const docs =
    `SELECT 'patients/'||patient_id::text||'/'||id::text AS name,mime,original FROM patient_files
    WHERE clinic_id=$1` +
    (keys.length === 2
      ? ' AND patient_id=$2'
      : " UNION ALL SELECT 'depenses/'||expense_id::text,mime,original FROM expense_files WHERE clinic_id=$1")
  await db.query('DECLARE bin NO SCROLL CURSOR FOR ' + docs, keys)
  for (;;) {
    const { rows } = await db.query('FETCH FORWARD 1 FROM bin')
    if (!rows.length) break
    const { name, mime, original } = rows[0]
    const ext: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/webp': 'webp',
      'image/png': 'png',
      'model/stl': 'stl',
      'application/pdf': 'pdf',
    }
    await out.entry('pieces/' + name + '.' + (ext[mime] ?? 'bin'), true)(original, true)
  }
  await db.query('CLOSE bin')
}
const guide = [
  'SUPER ORTO · Export de données fictives',
  '',
  'Cette copie contient des informations de démonstration. Conservez-la dans un emplacement protégé.',
  'Les fichiers JSON conservent les relations par identifiant. Le champ patient_id renvoie au champ id de patients.json.',
  'Les montants entiers sont exprimés en centimes d’euro. Les dates de rendez-vous sont locales à Paris.',
  'Le champ minute compte les minutes écoulées depuis minuit. Les horodatages techniques indiquent le décalage UTC.',
  'Les coordonnées des tracés sont ramenées à 10 000 unités pour chaque dimension de l’aperçu orienté.',
  'Les tableurs CSV sont encodés en UTF-8, avec séparateur point-virgule et protection des valeurs interprétables comme formules.',
  'Les originaux optionnels se trouvent dans pieces/patients/<patient_id>/<id>.<extension> ou pieces/depenses/<expense_id>.<extension>.',
  'Le manifeste JSON détaille le périmètre et les empreintes SHA-256 des fichiers. Les aperçus dérivés sont exclus.',
  'Les données de connexion, les invitations et les clés de partage ne figurent pas dans cette archive.',
  'Cet export lisible ne réinstalle pas un cabinet. Le fichier patients.csv peut servir de base à un import contrôlé de profils.',
].join('\r\n')
export async function makeArchive(
  db: PoolClient,
  res: Response,
  clinicId: string,
  patientId: string | null,
  includeFiles: boolean,
  summary: ExportSummary,
) {
  const keys = patientId ? [clinicId, patientId] : [clinicId]
  const out = output(res)
  const createdAt = new Date().toISOString()
  res.set('Cache-Control', 'private, no-store, no-transform')
  res.attachment('super-orto-' + (patientId ? 'dossier' : 'cabinet') + '-' + today() + '.zip')
  try {
    await out.entry('LIRE-MOI.txt')('\ufeff' + guide, true)
    for (const spec of datasets) {
      if (patientId && !spec.one) continue
      await streamTable(db, out, spec, keys)
      if (spec.spreadsheet || spec.source === 'patients') await streamTable(db, out, spec, keys, true)
    }
    if (includeFiles) await originals(db, out, keys)
    await out.entry('manifeste.json')(
      JSON.stringify(
        {
          application: 'Super Orto',
          format: 1,
          scope: patientId ? 'patient' : 'clinic',
          clinicId,
          patientId,
          createdAt,
          includeFiles,
          summary,
          files: out.files,
        },
        null,
        2,
      ),
      true,
    )
    return out.finish
  } catch (error) {
    out.abort()
    throw error
  }
}
