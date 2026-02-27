import { NotFoundError } from "../errors";
import { generateId } from "../db/seed-exercises";
import type { AsyncDatabase } from "../db/async-database";
import type { InviteClientDto } from "../dto/coaching.dto";

interface CoachClientRow {
  id: string;
  coach_id: string;
  client_id: string;
  status: string;
  invited_at: string;
  accepted_at: string | null;
}

interface UserInfoRow {
  id: string;
  name: string | null;
  email: string | null;
}

interface CoachingInviteRow {
  id: string;
  coach_id: string;
  email: string;
  token: string;
  created_at: string;
  claimed_at: string | null;
}

function mapCoachClient(row: CoachClientRow) {
  return {
    id: row.id,
    coachId: row.coach_id,
    clientId: row.client_id,
    status: row.status,
    invitedAt: row.invited_at,
    acceptedAt: row.accepted_at,
  };
}

export function createCoachingService(
  db: AsyncDatabase,
  deps: {
    sendCoachingInviteEmail: (
      to: string,
      coachName: string,
      isNewUser: boolean,
      token?: string,
    ) => Promise<void>;
  },
) {
  return {
    async listClients(coachId: string) {
      const rows = await db.query<CoachClientRow>(
        "SELECT * FROM coach_clients WHERE coach_id = ? AND status = 'accepted' ORDER BY accepted_at DESC",
        [coachId]
      );

      const results = [];
      for (const row of rows) {
        const client = await db.queryFirst<UserInfoRow>(
          "SELECT id, name, email FROM users WHERE id = ?",
          [row.client_id]
        );
        results.push({
          ...mapCoachClient(row),
          client: client ? { id: client.id, name: client.name, email: client.email } : null,
        });
      }
      return results;
    },

    async listInvites(userId: string) {
      // Sent invites (as coach)
      const sentRows = await db.query<CoachClientRow>(
        "SELECT * FROM coach_clients WHERE coach_id = ? AND status = 'pending' ORDER BY invited_at DESC",
        [userId]
      );
      const sent = [];
      for (const row of sentRows) {
        const client = await db.queryFirst<UserInfoRow>(
          "SELECT id, name, email FROM users WHERE id = ?",
          [row.client_id]
        );
        sent.push({
          ...mapCoachClient(row),
          client: client ? { id: client.id, name: client.name, email: client.email } : null,
        });
      }

      // Received invites (as client)
      const receivedRows = await db.query<CoachClientRow>(
        "SELECT * FROM coach_clients WHERE client_id = ? AND status = 'pending' ORDER BY invited_at DESC",
        [userId]
      );
      const received = [];
      for (const row of receivedRows) {
        const coach = await db.queryFirst<UserInfoRow>(
          "SELECT id, name, email FROM users WHERE id = ?",
          [row.coach_id]
        );
        received.push({
          ...mapCoachClient(row),
          coach: coach ? { id: coach.id, name: coach.name, email: coach.email } : null,
        });
      }

      // Email invites
      const emailInvites = await db.query<CoachingInviteRow>(
        "SELECT * FROM coaching_invites WHERE coach_id = ? AND claimed_at IS NULL ORDER BY created_at DESC",
        [userId]
      );
      const emailInvitesAsSent = emailInvites.map((inv) => ({
        id: inv.id,
        status: "pending",
        invitedAt: inv.created_at,
        type: "email_invite" as const,
        client: { id: "", name: null, email: inv.email },
      }));

      return {
        sent: [...sent, ...emailInvitesAsSent],
        received,
      };
    },

    async acceptInvite(userId: string, inviteId: string) {
      const invite = await db.queryFirst<CoachClientRow>(
        "SELECT * FROM coach_clients WHERE id = ?",
        [inviteId]
      );

      if (!invite || invite.client_id !== userId) {
        throw new NotFoundError("Invite");
      }

      if (invite.status !== "pending") {
        throw new Error("Invite already responded to");
      }

      const now = new Date().toISOString().replace("T", " ").replace("Z", "").slice(0, 19);
      await db.execute(
        "UPDATE coach_clients SET status = 'accepted', accepted_at = ? WHERE id = ?",
        [now, inviteId]
      );

      const updated = await db.queryFirst<CoachClientRow>(
        "SELECT * FROM coach_clients WHERE id = ?",
        [inviteId]
      );

      const coach = await db.queryFirst<UserInfoRow>(
        "SELECT id, name, email FROM users WHERE id = ?",
        [updated!.coach_id]
      );

      return {
        ...mapCoachClient(updated!),
        coach: coach ? { id: coach.id, name: coach.name, email: coach.email } : null,
      };
    },

    async declineInvite(userId: string, inviteId: string) {
      const invite = await db.queryFirst<CoachClientRow>(
        "SELECT * FROM coach_clients WHERE id = ?",
        [inviteId]
      );

      if (!invite || invite.client_id !== userId) {
        throw new NotFoundError("Invite");
      }

      if (invite.status !== "pending") {
        throw new Error("Invite already responded to");
      }

      await db.execute(
        "UPDATE coach_clients SET status = 'declined' WHERE id = ?",
        [inviteId]
      );

      const updated = await db.queryFirst<CoachClientRow>(
        "SELECT * FROM coach_clients WHERE id = ?",
        [inviteId]
      );
      return mapCoachClient(updated!);
    },

    async inviteClient(coachId: string, input: InviteClientDto) {
      const coach = await db.queryFirst<UserInfoRow>(
        "SELECT id, name, email FROM users WHERE id = ?",
        [coachId]
      );
      const coachName = coach?.name || coach?.email || "A coach";

      const clientUser = await db.queryFirst<UserInfoRow & { id: string }>(
        "SELECT id, name, email FROM users WHERE email = ?",
        [input.email]
      );

      if (clientUser) {
        if (clientUser.id === coachId) {
          throw new Error("You cannot invite yourself");
        }

        // Check existing relationship
        const existing = await db.queryFirst<CoachClientRow>(
          "SELECT * FROM coach_clients WHERE coach_id = ? AND client_id = ?",
          [coachId, clientUser.id]
        );

        if (existing && existing.status === "accepted") {
          throw new Error("This user is already your client");
        }

        if (existing && existing.status === "pending") {
          await deps.sendCoachingInviteEmail(input.email, coachName, false);
          return { ...mapCoachClient(existing), resent: true };
        }

        const inviteId = generateId();
        await db.execute(
          "INSERT INTO coach_clients (id, coach_id, client_id) VALUES (?, ?, ?)",
          [inviteId, coachId, clientUser.id]
        );

        const invite = await db.queryFirst<CoachClientRow>(
          "SELECT * FROM coach_clients WHERE id = ?",
          [inviteId]
        );

        await deps.sendCoachingInviteEmail(input.email, coachName, false);
        return {
          ...mapCoachClient(invite!),
          client: { id: clientUser.id, name: clientUser.name, email: clientUser.email },
        };
      } else {
        // User doesn't exist — send email invite
        const existingInvite = await db.queryFirst<CoachingInviteRow>(
          "SELECT * FROM coaching_invites WHERE email = ? AND coach_id = ? AND claimed_at IS NULL",
          [input.email, coachId]
        );

        if (existingInvite) {
          await deps.sendCoachingInviteEmail(input.email, coachName, true, existingInvite.token);
          return { id: existingInvite.id, email: existingInvite.email, type: "email_invite", resent: true };
        }

        const inviteId = generateId();
        const token = generateId();
        await db.execute(
          "INSERT INTO coaching_invites (id, coach_id, email, token) VALUES (?, ?, ?, ?)",
          [inviteId, coachId, input.email, token]
        );

        await deps.sendCoachingInviteEmail(input.email, coachName, true, token);
        return { id: inviteId, email: input.email, type: "email_invite" };
      }
    },
  };
}
