export interface Migration {
  version: number
  description: string
  up: string
}

export const SCHEMA_V1 = `-- Schema version: 1
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS _schema_version (
  version INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT,
  unit_system TEXT NOT NULL DEFAULT 'imperial',
  default_rest_sec INTEGER NOT NULL DEFAULT 90,
  show_rpe INTEGER NOT NULL DEFAULT 1,
  show_rir INTEGER NOT NULL DEFAULT 0,
  bodyweight REAL,
  default_reps_min INTEGER NOT NULL DEFAULT 8,
  default_reps_max INTEGER NOT NULL DEFAULT 12,
  default_sets INTEGER NOT NULL DEFAULT 3,
  is_coach INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS exercises (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  primary_muscles TEXT NOT NULL DEFAULT '[]',
  secondary_muscles TEXT NOT NULL DEFAULT '[]',
  equipment TEXT NOT NULL DEFAULT 'barbell',
  instructions TEXT NOT NULL DEFAULT '',
  is_custom INTEGER NOT NULL DEFAULT 0,
  is_bodyweight INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_exercises_user_id ON exercises(user_id);
CREATE INDEX IF NOT EXISTS idx_exercises_name ON exercises(name);

CREATE TABLE IF NOT EXISTS workouts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT 'Workout',
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'in_progress',
  started_at TEXT,
  completed_at TEXT,
  duration_sec INTEGER,
  notes TEXT NOT NULL DEFAULT '',
  bodyweight REAL,
  last_used_at TEXT,
  source_workout_id TEXT,
  program_workout_id TEXT REFERENCES program_workouts(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_workouts_user_id ON workouts(user_id);
CREATE INDEX IF NOT EXISTS idx_workouts_started_at ON workouts(started_at);
CREATE INDEX IF NOT EXISTS idx_workouts_status ON workouts(status);

CREATE TABLE IF NOT EXISTS workout_exercises (
  id TEXT PRIMARY KEY,
  workout_id TEXT NOT NULL REFERENCES workouts(id) ON DELETE CASCADE,
  exercise_id TEXT NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
  "order" INTEGER NOT NULL,
  superset_group INTEGER,
  notes TEXT NOT NULL DEFAULT '',
  is_warmup INTEGER NOT NULL DEFAULT 0,
  rest_seconds INTEGER,
  weight_unit TEXT NOT NULL DEFAULT 'lbs'
);

CREATE INDEX IF NOT EXISTS idx_workout_exercises_workout_id ON workout_exercises(workout_id);

CREATE TABLE IF NOT EXISTS workout_sets (
  id TEXT PRIMARY KEY,
  workout_exercise_id TEXT NOT NULL REFERENCES workout_exercises(id) ON DELETE CASCADE,
  set_number INTEGER NOT NULL,
  set_type TEXT NOT NULL DEFAULT 'working',
  weight REAL,
  reps INTEGER,
  rpe REAL,
  rir INTEGER,
  completed INTEGER NOT NULL DEFAULT 0,
  completed_at TEXT,
  duration_sec INTEGER,
  distance REAL,
  is_bodyweight INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_workout_sets_workout_exercise_id ON workout_sets(workout_exercise_id);

CREATE TABLE IF NOT EXISTS personal_records (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  exercise_id TEXT NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
  record_type TEXT NOT NULL,
  value REAL NOT NULL,
  achieved_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_personal_records_user_exercise ON personal_records(user_id, exercise_id);

CREATE TABLE IF NOT EXISTS programs (
  id TEXT PRIMARY KEY,
  coach_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  start_date TEXT NOT NULL,
  weeks INTEGER NOT NULL DEFAULT 4,
  status TEXT NOT NULL DEFAULT 'draft',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_programs_coach_id ON programs(coach_id);
CREATE INDEX IF NOT EXISTS idx_programs_client_id ON programs(client_id);

CREATE TABLE IF NOT EXISTS program_workouts (
  id TEXT PRIMARY KEY,
  program_id TEXT NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT 'Workout',
  day_of_week INTEGER NOT NULL,
  week_number INTEGER NOT NULL,
  "order" INTEGER NOT NULL DEFAULT 0,
  source_workout_id TEXT
);

CREATE INDEX IF NOT EXISTS idx_program_workouts_program_id ON program_workouts(program_id);

CREATE TABLE IF NOT EXISTS coaching_invites (
  id TEXT PRIMARY KEY,
  coach_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  token TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  claimed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_coaching_invites_email ON coaching_invites(email);
CREATE INDEX IF NOT EXISTS idx_coaching_invites_coach_id ON coaching_invites(coach_id);

CREATE TABLE IF NOT EXISTS coach_clients (
  id TEXT PRIMARY KEY,
  coach_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending',
  invited_at TEXT NOT NULL DEFAULT (datetime('now')),
  accepted_at TEXT,
  UNIQUE(coach_id, client_id)
);

CREATE INDEX IF NOT EXISTS idx_coach_clients_coach_id ON coach_clients(coach_id);
CREATE INDEX IF NOT EXISTS idx_coach_clients_client_id ON coach_clients(client_id);`

export const migrations: Migration[] = [
  {
    version: 1,
    description: "Initial schema",
    up: SCHEMA_V1,
  },
  {
    version: 2,
    description: "Add media table",
    up: `CREATE TABLE IF NOT EXISTS media (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL DEFAULT 'photo',
  filename TEXT NOT NULL,
  path TEXT NOT NULL,
  thumbnail_path TEXT,
  mime_type TEXT NOT NULL DEFAULT 'image/jpeg',
  entity_type TEXT,
  entity_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);\nCREATE INDEX IF NOT EXISTS idx_media_user_id ON media(user_id);\nCREATE INDEX IF NOT EXISTS idx_media_entity ON media(entity_type, entity_id)`,
  },
]

import type { AsyncDatabase } from "./async-database"

export interface SqliteDatabase {
  exec(sql: string): void
  run(sql: string, params?: unknown[]): void
  get<T = unknown>(sql: string, params?: unknown[]): T | undefined
  all<T = unknown>(sql: string, params?: unknown[]): T[]
}

export async function runMigrations(db: SqliteDatabase): Promise<void> {
  // Ensure the version table exists
  db.exec(`
    CREATE TABLE IF NOT EXISTS _schema_version (
      version INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `)

  // Get current version
  const row = db.get<{ version: number }>(
    "SELECT MAX(version) as version FROM _schema_version"
  )
  const currentVersion = row?.version ?? 0

  // Apply pending migrations
  for (const migration of migrations) {
    if (migration.version > currentVersion) {
      console.log(`Applying migration v${migration.version}: ${migration.description}`)

      // Split SQL by semicolons and execute each statement
      // Be careful with statements containing semicolons in defaults (datetime('now'))
      const statements = migration.up
        .split(/;\s*\n/)
        .map((s) => s.trim())
        .filter((s) => s.length > 0 && !s.startsWith("--"))

      for (const statement of statements) {
        db.exec(statement)
      }

      db.run(
        "INSERT INTO _schema_version (version) VALUES (?)",
        [migration.version]
      )

      console.log(`Migration v${migration.version} applied.`)
    }
  }
}

export async function runMigrationsAsync(db: AsyncDatabase): Promise<void> {
  // Ensure the version table exists
  await db.execute(`CREATE TABLE IF NOT EXISTS _schema_version (
    version INTEGER PRIMARY KEY,
    description TEXT NOT NULL,
    applied_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`)

  // Get applied versions
  const applied = await db.query<{ version: number }>(
    "SELECT version FROM _schema_version ORDER BY version"
  )
  const appliedVersions = new Set(applied.map((r) => r.version))

  // Apply pending migrations
  for (const migration of migrations) {
    if (appliedVersions.has(migration.version)) continue

    console.log(`Applying migration v${migration.version}: ${migration.description}`)

    const statements = migration.up
      .split(/;\s*\n/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && !s.startsWith("--"))

    await db.transaction(async (txDb) => {
      for (const stmt of statements) {
        await txDb.execute(stmt)
      }

      await txDb.execute(
        "INSERT INTO _schema_version (version, description) VALUES (?, ?)",
        [migration.version, migration.description]
      )
    })

    console.log(`Migration v${migration.version} applied.`)
  }
}
