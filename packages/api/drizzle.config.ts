import { defineConfig } from "drizzle-kit"
import { config } from "dotenv"

// Load DATABASE_URL from a local .env (gitignored) when run from packages/api.
// In CI/prod, the env var is already set and this is a no-op.
config()

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
})
