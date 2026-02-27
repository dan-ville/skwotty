import { NotFoundError } from "../errors";
import type { AsyncDatabase } from "../db/async-database";
import type { UpdateSettingsDto, ChangePasswordDto } from "../dto/user.dto";

interface UserRow {
  id: string;
  name: string | null;
  unit_system: string;
  default_rest_sec: number;
  show_rpe: number;
  show_rir: number;
  bodyweight: number | null;
  default_reps_min: number;
  default_reps_max: number;
  default_sets: number;
  is_coach: number;
  created_at: string;
  updated_at: string;
}

interface UserPasswordRow {
  hashed_password: string;
}

function mapUserSettings(row: UserRow) {
  return {
    id: row.id,
    name: row.name,
    createdAt: row.created_at,
    unitSystem: row.unit_system,
    defaultRestSec: row.default_rest_sec,
    showRpe: !!row.show_rpe,
    showRir: !!row.show_rir,
    bodyweight: row.bodyweight,
    defaultRepsMin: row.default_reps_min,
    defaultRepsMax: row.default_reps_max,
    defaultSets: row.default_sets,
    isCoach: !!row.is_coach,
  };
}

export function createUserService(
  db: AsyncDatabase,
  deps: {
    compare: (plain: string, hashed: string) => Promise<boolean>;
    hash: (plain: string, rounds: number) => Promise<string>;
  },
) {
  return {
    async getSettings(userId: string) {
      const row = await db.queryFirst<UserRow>(
        "SELECT * FROM users WHERE id = ?",
        [userId]
      );
      if (!row) throw new NotFoundError("User");
      return mapUserSettings(row);
    },

    async updateSettings(userId: string, input: UpdateSettingsDto) {
      const setClauses: string[] = [];
      const params: unknown[] = [];

      if (input.name !== undefined) { setClauses.push("name = ?"); params.push(input.name); }
      if (input.unitSystem !== undefined) { setClauses.push("unit_system = ?"); params.push(input.unitSystem); }
      if (input.defaultRestSec !== undefined) { setClauses.push("default_rest_sec = ?"); params.push(input.defaultRestSec); }
      if (input.showRpe !== undefined) { setClauses.push("show_rpe = ?"); params.push(input.showRpe ? 1 : 0); }
      if (input.showRir !== undefined) { setClauses.push("show_rir = ?"); params.push(input.showRir ? 1 : 0); }
      if (input.bodyweight !== undefined) { setClauses.push("bodyweight = ?"); params.push(input.bodyweight); }
      if (input.defaultRepsMin !== undefined) { setClauses.push("default_reps_min = ?"); params.push(input.defaultRepsMin); }
      if (input.defaultRepsMax !== undefined) { setClauses.push("default_reps_max = ?"); params.push(input.defaultRepsMax); }
      if (input.defaultSets !== undefined) { setClauses.push("default_sets = ?"); params.push(input.defaultSets); }
      if (input.isCoach !== undefined) { setClauses.push("is_coach = ?"); params.push(input.isCoach ? 1 : 0); }

      if (setClauses.length > 0) {
        setClauses.push("updated_at = datetime('now')");
        params.push(userId);
        await db.execute(
          `UPDATE users SET ${setClauses.join(", ")} WHERE id = ?`,
          params
        );
      }

      const row = await db.queryFirst<UserRow>(
        "SELECT * FROM users WHERE id = ?",
        [userId]
      );
      return mapUserSettings(row!);
    },

    async changePassword(userId: string, input: ChangePasswordDto) {
      // Note: The local SQLite schema doesn't have a hashed_password column
      // because local-first doesn't use password auth. This method is kept
      // for web-server compatibility where the user table may have it.
      const user = await db.queryFirst<UserPasswordRow>(
        "SELECT hashed_password FROM users WHERE id = ?",
        [userId]
      );
      if (!user) throw new NotFoundError("User");

      const isValid = await deps.compare(input.currentPassword, user.hashed_password);
      if (!isValid) {
        throw new Error("Current password is incorrect");
      }

      const hashedPassword = await deps.hash(input.newPassword, 12);
      await db.execute(
        "UPDATE users SET hashed_password = ? WHERE id = ?",
        [hashedPassword, userId]
      );
    },

    async getRoles(userId: string) {
      const user = await db.queryFirst<{ is_coach: number }>(
        "SELECT is_coach FROM users WHERE id = ?",
        [userId]
      );

      const clientRow = await db.queryFirst<{ count: number }>(
        "SELECT COUNT(*) as count FROM coach_clients WHERE client_id = ? AND status = 'accepted'",
        [userId]
      );

      const pendingRow = await db.queryFirst<{ count: number }>(
        "SELECT COUNT(*) as count FROM coach_clients WHERE client_id = ? AND status = 'pending'",
        [userId]
      );

      return {
        isCoach: !!(user?.is_coach),
        isClient: (clientRow?.count ?? 0) > 0,
        pendingInvites: pendingRow?.count ?? 0,
      };
    },
  };
}
