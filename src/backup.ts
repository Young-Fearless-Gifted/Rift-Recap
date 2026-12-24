/**
 * A copy of the whole database in one file, and the way back.
 *
 * Supabase's free plan keeps no backups, and rank history, records and the
 * reports already posted cannot be read from Riot again. The file is one JSON
 * line per row, written by Postgres itself, so numbers and timestamps come
 * back exactly as they were.
 */
import type { Client } from 'pg'

/** Every table, parents before the tables that point at them. */
export const BACKUP_TABLES = [
  'guilds',
  'players',
  'guild_members',
  'matches',
  'performances',
  'squad_games',
  'rank_snapshots',
  'records',
  'milestones',
  'moments',
  'sessions',
  'session_matches',
  'typed_games',
] as const

export interface BackupHeader {
  readonly format: 'rift-recap-backup-1'
  readonly takenAt: string
  /** The schema the rows belong to. */
  readonly migrations: readonly string[]
  readonly rows: Readonly<Record<string, number>>
}

/** Rows sent to the database at a time when restoring. A match is about 50 kB. */
const CHUNK = 100

const migrationsIn = async (client: Client): Promise<string[]> =>
  (await client.query('SELECT migration_name AS name FROM _prisma_migrations ORDER BY migration_name')).rows.map(
    (row: { name: string }) => row.name,
  )

/** Read everything at one moment, so a game saved halfway through cannot split it. */
export async function takeBackup(client: Client): Promise<string> {
  await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
  try {
    const lines: string[] = []
    const rows: Record<string, number> = {}
    for (const table of BACKUP_TABLES) {
      // The code can be a migration ahead of the database. That must not cost a day's backup.
      const { rows: found } = await client.query('SELECT to_regclass($1) AS oid', [`public."${table}"`])
      if (found[0]?.oid === null) continue
      const result = await client.query(`SELECT row_to_json(t)::text AS line FROM "${table}" t`)
      rows[table] = result.rows.length
      for (const { line } of result.rows as { line: string }[]) lines.push(`${table}\t${line}`)
    }
    const header: BackupHeader = {
      format: 'rift-recap-backup-1',
      takenAt: new Date().toISOString(),
      migrations: await migrationsIn(client),
      rows,
    }
    return [JSON.stringify(header), ...lines].join('\n')
  } finally {
    await client.query('ROLLBACK')
  }
}

/** Split a backup into its header and rows, and refuse one that is cut short. */
export function readBackup(text: string): { header: BackupHeader; rows: ReadonlyMap<string, string[]> } {
  const [first = '', ...lines] = text.split('\n')
  const header = JSON.parse(first) as BackupHeader
  if (header.format !== 'rift-recap-backup-1') throw new Error('This is not a Rift Recap backup.')

  const rows = new Map<string, string[]>(BACKUP_TABLES.map((table) => [table, []]))
  for (const line of lines) {
    const tab = line.indexOf('\t')
    rows.get(line.slice(0, tab))?.push(line.slice(tab + 1))
  }
  for (const table of BACKUP_TABLES) {
    // A backup from before a table existed has nothing for it, which is not damage.
    const [found, expected] = [rows.get(table)?.length ?? 0, header.rows[table] ?? 0]
    if (found !== expected) throw new Error(`The backup is damaged: ${found} of ${expected} rows in ${table}.`)
  }
  return { header, rows }
}

/** Put a backup into an empty database that has the same migrations. All of it, or none. */
export async function restoreBackup(client: Client, text: string): Promise<BackupHeader> {
  const { header, rows } = readBackup(text)

  const present = new Set(await migrationsIn(client))
  const missing = header.migrations.filter((name) => !present.has(name))
  if (missing.length > 0) {
    throw new Error(`Run the migrations on the new database first. Missing: ${missing.join(', ')}`)
  }

  await client.query('BEGIN')
  try {
    for (const table of BACKUP_TABLES) {
      const { rows: found } = await client.query(`SELECT 1 FROM "${table}" LIMIT 1`)
      if (found.length > 0) throw new Error(`${table} already has rows. Restore only into an empty database.`)
    }
    for (const table of BACKUP_TABLES) {
      const lines = rows.get(table) ?? []
      if (lines.length === 0) continue
      // Only the columns the backup has, so one added since then gets its default.
      const columns = Object.keys(JSON.parse(lines[0]!) as object).map((name) => `"${name}"`).join(', ')
      for (let at = 0; at < lines.length; at += CHUNK) {
        await client.query(
          `INSERT INTO "${table}" (${columns}) SELECT ${columns} FROM json_populate_recordset(NULL::"${table}", $1::json)`,
          [`[${lines.slice(at, at + CHUNK).join(',')}]`],
        )
      }
    }
    await client.query('COMMIT')
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  }
  return header
}
