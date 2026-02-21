import { prisma } from "@/lib/db";
import { NotFoundError } from "@/lib/api-helpers";
import { sendCoachingInviteEmail } from "@/lib/email";
import type { InviteClientDto } from "@/lib/dto/coaching.dto";

export async function listClients(coachId: string) {
  return prisma.coachClient.findMany({
    where: { coachId, status: "accepted" },
    include: {
      client: { select: { id: true, name: true, email: true } },
    },
    orderBy: { acceptedAt: "desc" },
  });
}

export async function listInvites(userId: string) {
  const [sent, received, emailInvites] = await Promise.all([
    prisma.coachClient.findMany({
      where: { coachId: userId, status: "pending" },
      include: {
        client: { select: { id: true, name: true, email: true } },
      },
      orderBy: { invitedAt: "desc" },
    }),
    prisma.coachClient.findMany({
      where: { clientId: userId, status: "pending" },
      include: {
        coach: { select: { id: true, name: true, email: true } },
      },
      orderBy: { invitedAt: "desc" },
    }),
    prisma.coachingInvite.findMany({
      where: { coachId: userId, claimedAt: null },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const emailInvitesAsSent = emailInvites.map((inv) => ({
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
}

export async function acceptInvite(userId: string, inviteId: string) {
  const invite = await prisma.coachClient.findUnique({ where: { id: inviteId } });

  if (!invite || invite.clientId !== userId) {
    throw new NotFoundError("Invite");
  }

  if (invite.status !== "pending") {
    throw new Error("Invite already responded to");
  }

  return prisma.coachClient.update({
    where: { id: inviteId },
    data: { status: "accepted", acceptedAt: new Date() },
    include: {
      coach: { select: { id: true, name: true, email: true } },
    },
  });
}

export async function declineInvite(userId: string, inviteId: string) {
  const invite = await prisma.coachClient.findUnique({ where: { id: inviteId } });

  if (!invite || invite.clientId !== userId) {
    throw new NotFoundError("Invite");
  }

  if (invite.status !== "pending") {
    throw new Error("Invite already responded to");
  }

  return prisma.coachClient.update({
    where: { id: inviteId },
    data: { status: "declined" },
  });
}

export async function inviteClient(coachId: string, input: InviteClientDto) {
  const coach = await prisma.user.findUnique({
    where: { id: coachId },
    select: { name: true, email: true },
  });
  const coachName = coach?.name || coach?.email || "A coach";

  const clientUser = await prisma.user.findUnique({
    where: { email: input.email },
  });

  if (clientUser) {
    if (clientUser.id === coachId) {
      throw new Error("You cannot invite yourself");
    }

    const existing = await prisma.coachClient.findUnique({
      where: { coachId_clientId: { coachId, clientId: clientUser.id } },
    });

    if (existing && existing.status === "accepted") {
      throw new Error("This user is already your client");
    }

    if (existing && existing.status === "pending") {
      await sendCoachingInviteEmail(input.email, coachName, false);
      return { ...existing, resent: true };
    }

    const invite = await prisma.coachClient.create({
      data: { coachId, clientId: clientUser.id },
      include: {
        client: { select: { id: true, name: true, email: true } },
      },
    });

    await sendCoachingInviteEmail(input.email, coachName, false);
    return invite;
  } else {
    const existingInvite = await prisma.coachingInvite.findFirst({
      where: { email: input.email, coachId, claimedAt: null },
    });

    if (existingInvite) {
      await sendCoachingInviteEmail(input.email, coachName, true, existingInvite.token);
      return { id: existingInvite.id, email: existingInvite.email, type: "email_invite", resent: true };
    }

    const invite = await prisma.coachingInvite.create({
      data: { email: input.email, coachId },
    });

    await sendCoachingInviteEmail(input.email, coachName, true, invite.token);
    return { id: invite.id, email: invite.email, type: "email_invite" };
  }
}
