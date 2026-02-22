import { NotFoundError } from "../errors";
import type { InviteClientDto } from "../dto/coaching.dto";

export function createCoachingService(
  db: any,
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
      return db.coachClient.findMany({
        where: { coachId, status: "accepted" },
        include: {
          client: { select: { id: true, name: true, email: true } },
        },
        orderBy: { acceptedAt: "desc" },
      });
    },

    async listInvites(userId: string) {
      const [sent, received, emailInvites] = await Promise.all([
        db.coachClient.findMany({
          where: { coachId: userId, status: "pending" },
          include: {
            client: { select: { id: true, name: true, email: true } },
          },
          orderBy: { invitedAt: "desc" },
        }),
        db.coachClient.findMany({
          where: { clientId: userId, status: "pending" },
          include: {
            coach: { select: { id: true, name: true, email: true } },
          },
          orderBy: { invitedAt: "desc" },
        }),
        db.coachingInvite.findMany({
          where: { coachId: userId, claimedAt: null },
          orderBy: { createdAt: "desc" },
        }),
      ]);

      const emailInvitesAsSent = emailInvites.map((inv: any) => ({
        id: inv.id,
        status: "pending",
        invitedAt: inv.createdAt.toISOString(),
        type: "email_invite" as const,
        client: { id: "", name: null, email: inv.email },
      }));

      return {
        sent: [...sent, ...emailInvitesAsSent],
        received,
      };
    },

    async acceptInvite(userId: string, inviteId: string) {
      const invite = await db.coachClient.findUnique({ where: { id: inviteId } });

      if (!invite || invite.clientId !== userId) {
        throw new NotFoundError("Invite");
      }

      if (invite.status !== "pending") {
        throw new Error("Invite already responded to");
      }

      return db.coachClient.update({
        where: { id: inviteId },
        data: { status: "accepted", acceptedAt: new Date() },
        include: {
          coach: { select: { id: true, name: true, email: true } },
        },
      });
    },

    async declineInvite(userId: string, inviteId: string) {
      const invite = await db.coachClient.findUnique({ where: { id: inviteId } });

      if (!invite || invite.clientId !== userId) {
        throw new NotFoundError("Invite");
      }

      if (invite.status !== "pending") {
        throw new Error("Invite already responded to");
      }

      return db.coachClient.update({
        where: { id: inviteId },
        data: { status: "declined" },
      });
    },

    async inviteClient(coachId: string, input: InviteClientDto) {
      const coach = await db.user.findUnique({
        where: { id: coachId },
        select: { name: true, email: true },
      });
      const coachName = coach?.name || coach?.email || "A coach";

      const clientUser = await db.user.findUnique({
        where: { email: input.email },
      });

      if (clientUser) {
        if (clientUser.id === coachId) {
          throw new Error("You cannot invite yourself");
        }

        const existing = await db.coachClient.findUnique({
          where: { coachId_clientId: { coachId, clientId: clientUser.id } },
        });

        if (existing && existing.status === "accepted") {
          throw new Error("This user is already your client");
        }

        if (existing && existing.status === "pending") {
          await deps.sendCoachingInviteEmail(input.email, coachName, false);
          return { ...existing, resent: true };
        }

        const invite = await db.coachClient.create({
          data: { coachId, clientId: clientUser.id },
          include: {
            client: { select: { id: true, name: true, email: true } },
          },
        });

        await deps.sendCoachingInviteEmail(input.email, coachName, false);
        return invite;
      } else {
        const existingInvite = await db.coachingInvite.findFirst({
          where: { email: input.email, coachId, claimedAt: null },
        });

        if (existingInvite) {
          await deps.sendCoachingInviteEmail(input.email, coachName, true, existingInvite.token);
          return { id: existingInvite.id, email: existingInvite.email, type: "email_invite", resent: true };
        }

        const invite = await db.coachingInvite.create({
          data: { email: input.email, coachId },
        });

        await deps.sendCoachingInviteEmail(input.email, coachName, true, invite.token);
        return { id: invite.id, email: invite.email, type: "email_invite" };
      }
    },
  };
}
