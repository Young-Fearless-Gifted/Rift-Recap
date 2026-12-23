import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BACKUP_TABLES, readBackup } from '../src/backup.ts'

const schema = readFileSync('prisma/schema.prisma', 'utf8')

const backup = (rows: Partial<Record<string, number>>, ...lines: string[]): string =>
  [
    JSON.stringify({
      format: 'rift-recap-backup-1', takenAt: '2026-12-22T00:00:00Z', migrations: [],
      rows: { ...Object.fromEntries(BACKUP_TABLES.map((table) => [table, 0])), ...rows },
    }),
    ...lines,
  ].join('\n')

describe('a backup', () => {
  it('covers every table in the schema', () => {
    const tables = [...schema.matchAll(/@@map\("(\w+)"\)/g)].map((match) => match[1])
    expect([...BACKUP_TABLES].sort()).toEqual(tables.sort())
  })

  it('lists a table after everything it points at, so it can be put back in order', () => {
    const tableOf = new Map(
      [...schema.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)].map(([, model, body]) => [
        model, { table: /@@map\("(\w+)"\)/.exec(body!)![1]!, body: body! },
      ]),
    )
    const place = (table: string) => (BACKUP_TABLES as readonly string[]).indexOf(table)
    for (const { table, body } of tableOf.values()) {
      for (const [, parent] of body.matchAll(/(\w+)\??\s+@relation\(fields/g)) {
        expect(place(tableOf.get(parent)!.table), `${table} needs ${parent}`).toBeLessThan(place(table))
      }
    }
  })

  it('keeps each row exactly as written', () => {
    const row = '{"match_id":"NA1_1","raw":{"score":0.1234567890123456,"note":"a\\tb"}}'
    expect(readBackup(backup({ matches: 1 }, `matches\t${row}`)).rows.get('matches')).toEqual([row])
  })

  it('still opens when it is older than a table', () => {
    const [header = '', ...lines] = backup({}).split('\n')
    const older = JSON.parse(header) as { rows: Record<string, number> }
    delete older.rows['moments']
    expect(readBackup([JSON.stringify(older), ...lines].join('\n')).rows.get('moments')).toEqual([])
  })

  it('is refused when it is cut short or is something else', () => {
    expect(() => readBackup(backup({ matches: 2 }, 'matches\t{}'))).toThrow('damaged')
    expect(() => readBackup('{"hello":1}')).toThrow('not a Rift Recap backup')
  })
})
