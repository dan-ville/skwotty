import { PrismaClient } from "@/generated/prisma/client"
import { PrismaPg } from "@prisma/adapter-pg"
import { Pool } from "pg"

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
  prismaSchemaVersion: string | undefined
}

// Bump this when schema changes to bust the dev cache
const SCHEMA_VERSION = "4"

function createPrismaClient() {
  const url = new URL(process.env.DATABASE_URL!)
  url.searchParams.delete("sslmode")
  url.searchParams.delete("pgbouncer")
  const pool = new Pool({
    connectionString: url.toString(),
    ssl: { rejectUnauthorized: false },
  })
  const adapter = new PrismaPg(pool)
  return new PrismaClient({ adapter })
}

// Invalidate cached client when schema version changes
if (globalForPrisma.prismaSchemaVersion !== SCHEMA_VERSION) {
  globalForPrisma.prisma = undefined
  globalForPrisma.prismaSchemaVersion = SCHEMA_VERSION
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient()

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma
