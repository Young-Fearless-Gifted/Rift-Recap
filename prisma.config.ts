import { defineConfig } from 'prisma/config'
import { migrationUrl } from './src/dbConnection.ts'

// Prisma 7 does not load .env automatically, and this project has no `dotenv`
// dependency: Node's built-in loader covers it. A missing .env is fine — in prod
// Railway injects the variables directly.
try {
  process.loadEnvFile()
} catch {
  // no .env on disk — fall through to the real environment
}

// `datasource` is attached only when DATABASE_URL is set, so `prisma generate`
// works on a fresh clone before anyone has written a .env. The migrate and studio
// commands do need it, and Prisma says so plainly when it is absent.
const url = process.env.DATABASE_URL

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  ...(url ? { datasource: { url: migrationUrl(url) } } : {}),
})
