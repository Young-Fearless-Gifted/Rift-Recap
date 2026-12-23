/**
 * Save a copy of the database to a folder on this computer.
 *
 * ```
 * npm run backup
 * npm run backup:restore -- <file>     # into RESTORE_DATABASE_URL, which must be empty
 * ```
 *
 * The files hold private page links and Discord ids, so they stay outside the
 * repo and only this account can read them. The newest KEEP are kept.
 */
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'
import { Client } from 'pg'
import { readBackup, restoreBackup, takeBackup } from '../src/backup.ts'
import { connectionTo } from '../src/dbConnection.ts'

const KEEP = 30
const FOLDER = process.env.BACKUP_DIR || join(homedir(), 'Rift-Recap-Backups')
const NAME = /^rift-recap-[\dT-]+\.gz$/

async function withDatabase<T>(url: string | undefined, name: string, run: (client: Client) => Promise<T>): Promise<T> {
  if (!url) throw new Error(`${name} is not set.`)
  const client = new Client(connectionTo(url))
  await client.connect()
  try {
    return await run(client)
  } finally {
    await client.end()
  }
}

const describe = (rows: Readonly<Record<string, number>>): string =>
  `${rows['matches']} matches, ${rows['performances']} performances, ${rows['records']} records, ${rows['rank_snapshots']} ranks`

async function save(): Promise<void> {
  const text = await withDatabase(process.env.DATABASE_URL, 'DATABASE_URL', takeBackup)

  await mkdir(FOLDER, { recursive: true, mode: 0o700 })
  const name = `rift-recap-${new Date().toISOString().slice(0, 19).replaceAll(':', '-')}.gz`
  const file = join(FOLDER, name)
  // Written under another name first, so a crash never leaves half a backup that looks whole.
  await writeFile(`${file}.part`, gzipSync(text), { mode: 0o600 })
  const { header } = readBackup(gunzipSync(await readFile(`${file}.part`)).toString('utf8'))
  await rename(`${file}.part`, file)

  const old = (await readdir(FOLDER)).filter((entry) => NAME.test(entry)).sort().slice(0, -KEEP)
  for (const entry of old) await rm(join(FOLDER, entry))
  console.log(`${header.takenAt} saved ${file}: ${describe(header.rows)}`)
}

async function restore(file: string | undefined): Promise<void> {
  if (!file) throw new Error('Name the backup file: npm run backup:restore -- <file>')
  const text = gunzipSync(await readFile(file)).toString('utf8')
  const header = await withDatabase(process.env.RESTORE_DATABASE_URL, 'RESTORE_DATABASE_URL', (client) =>
    restoreBackup(client, text),
  )
  console.log(`Restored the backup from ${header.takenAt}: ${describe(header.rows)}`)
}

const [command, file] = process.argv.slice(2)
await (command === 'restore' ? restore(file) : save()).catch((error: unknown) => {
  console.error(`${new Date().toISOString()} ${error instanceof Error ? error.message : String(error)}`)
  process.exitCode = 1
})
