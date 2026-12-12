import { Pool, type PoolClient } from 'pg'
import { readdir, readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL manquante')
export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 12,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
  statement_timeout: 15_000,
})
pool.on('error', () => console.error('Connexion PostgreSQL interrompue'))

export async function transaction<T>(work: (db: PoolClient) => Promise<T>) {
  const db = await pool.connect()
  try {
    await db.query('BEGIN')
    const result = await work(db)
    await db.query('COMMIT')
    return result
  } catch (error) {
    await db.query('ROLLBACK')
    throw error
  } finally {
    db.release()
  }
}

export async function migrate(prepareAuth: () => Promise<void>) {
  await transaction(async (db) => {
    await db.query("SELECT pg_advisory_xact_lock(hashtext('superorto:migrations'))")
    await prepareAuth()
    await db.query(
      'CREATE TABLE IF NOT EXISTS so_migrations (file text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())',
    )
    const dir = new URL('./migrations/', import.meta.url)
    for (const file of (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort()) {
      const sql = await readFile(new URL(file, dir), 'utf8')
      const checksum = createHash('sha256').update(sql).digest('hex')
      const prev = await db.query('SELECT checksum FROM so_migrations WHERE file=$1', [file])
      if (prev.rowCount) {
        if (prev.rows[0].checksum !== checksum)
          throw new Error('Migration modifiée après application ' + file)
        continue
      }
      await db.query(sql)
      await db.query('INSERT INTO so_migrations(file,checksum) VALUES ($1,$2)', [file, checksum])
    }
  })
}
