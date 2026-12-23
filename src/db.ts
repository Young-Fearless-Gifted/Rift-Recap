import { PrismaPg } from '@prisma/adapter-pg'
import { z } from 'zod'
import { connectionTo } from './dbConnection.ts'
import { PrismaClient } from './generated/client.ts'

// Read on its own rather than from env.ts, which also demands the Discord token
// and the Riot key. The web page shares these queries and must hold neither.
const connectionString = z.string().min(1).parse(process.env.DATABASE_URL, {
  error: () => 'DATABASE_URL is missing',
})

// Prisma 7 requires a driver adapter; the connection string never lives in the schema.
const adapter = new PrismaPg(connectionTo(connectionString))

export const prisma = new PrismaClient({ adapter })
