import type { PoolClient } from 'pg'
import type { Settings } from '../shared/models.ts'
import { allowedReason } from '../shared/reasons.ts'
import { HttpError } from './http.ts'

export function requireReason(settings: Settings, kind: string, existing?: string) {
  if (!allowedReason(settings, kind, existing))
    throw new HttpError(422, 'Ce motif est inconnu ou archivé. Choisissez un motif actif du cabinet.')
}

// Existing appointments and waiting-list requests are still actionable when
// the owner archives a label. Read their original reason under the clinic lock.
export async function keepReason(
  db: PoolClient,
  clinicId: string,
  settings: Settings,
  kind: string,
  ref?: { visit: string } | { task: string },
) {
  if (allowedReason(settings, kind)) return
  const previous = !ref
    ? undefined
    : 'visit' in ref
      ? (await db.query('SELECT kind FROM visits WHERE clinic_id=$1 AND id=$2', [clinicId, ref.visit]))
          .rows[0]
      : (
          await db.query(
            "SELECT availability->>'kind' AS kind FROM tasks WHERE clinic_id=$1 AND id=$2",
            [clinicId, ref.task],
          )
        ).rows[0]
  requireReason(settings, kind, previous?.kind)
}
