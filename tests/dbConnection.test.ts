import { X509Certificate } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { SUPABASE_CA, connectionTo, migrationUrl } from '../src/dbConnection.ts'

const DIRECT = 'postgresql://postgres:p%40ss@db.example.supabase.co:5432/postgres'
const POOLER = 'postgresql://postgres.example:p%40ss@aws-0-us-east-1.pooler.supabase.com:6543/postgres'
const LOCAL = 'postgresql://me@localhost:5432/rift'

describe('the database connection', () => {
  it('is encrypted and checked against Supabase’s certificate, direct or pooled', () => {
    for (const url of [DIRECT, POOLER]) {
      expect(connectionTo(url)).toEqual({ connectionString: url, ssl: { ca: SUPABASE_CA } })
    }
  })

  it('cannot be weakened by a setting in the address', () => {
    const { connectionString, ssl } = connectionTo(`${POOLER}?sslmode=disable&pgbouncer=true`)
    expect(connectionString).toBe(`${POOLER}?pgbouncer=true`)
    expect(ssl).toBeDefined()
  })

  it('leaves another Postgres alone, and is not fooled by a lookalike host', () => {
    expect(connectionTo(LOCAL)).toEqual({ connectionString: LOCAL })
    expect(migrationUrl(LOCAL)).toBe(LOCAL)
    expect(connectionTo('postgresql://a@notsupabase.co/x').ssl).toBeUndefined()
  })

  it('makes migrations refuse an unencrypted connection', () => {
    expect(migrationUrl(DIRECT)).toBe(`${DIRECT}?sslmode=require`)
    expect(migrationUrl(`${DIRECT}?sslmode=disable`)).toBe(`${DIRECT}?sslmode=require`)
  })

  it('carries the certificate Supabase publishes', () => {
    const certificate = new X509Certificate(SUPABASE_CA)
    expect(certificate.subject).toContain('CN=Supabase Root 2021 CA')
    expect(certificate.verify(certificate.publicKey)).toBe(true)
  })
})

describe('table access', () => {
  it('turns row level security on for every table in the schema', () => {
    const tables = [...readFileSync('prisma/schema.prisma', 'utf8').matchAll(/@@map\("(\w+)"\)/g)].map((m) => m[1])
    const migrations = readdirSync('prisma/migrations', { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => readFileSync(`prisma/migrations/${entry.name}/migration.sql`, 'utf8'))
      .join('\n')

    expect(tables.length).toBeGreaterThan(0)
    for (const table of tables) {
      expect(migrations, table).toContain(`ALTER TABLE "${table}" ENABLE ROW LEVEL SECURITY`)
    }
  })
})
