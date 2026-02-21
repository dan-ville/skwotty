import { prisma } from "@/lib/db";
import { compare, hash } from "bcryptjs";
import { NotFoundError } from "@/lib/api-helpers";
import type { UpdateSettingsDto, ChangePasswordDto } from "@/lib/dto/user.dto";

const settingsSelect = {
  id: true,
  name: true,
  email: true,
  createdAt: true,
  unitSystem: true,
  defaultRestSec: true,
  showRpe: true,
  showRir: true,
  bodyweight: true,
  defaultRepsMin: true,
  defaultRepsMax: true,
  defaultSets: true,
  isCoach: true,
};

export async function getSettings(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: settingsSelect,
  });

  if (!user) throw new NotFoundError("User");
  return user;
}

export async function updateSettings(userId: string, input: UpdateSettingsDto) {
  return prisma.user.update({
    where: { id: userId },
    data: input,
    select: settingsSelect,
  });
}

export async function changePassword(userId: string, input: ChangePasswordDto) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { hashedPassword: true },
  });

  if (!user) throw new NotFoundError("User");

  const isValid = await compare(input.currentPassword, user.hashedPassword);
  if (!isValid) {
    throw new Error("Current password is incorrect");
  }

  const hashedPassword = await hash(input.newPassword, 12);

  await prisma.user.update({
    where: { id: userId },
    data: { hashedPassword },
  });
}

export async function getRoles(userId: string) {
  const [user, clientCount, pendingInvites] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { isCoach: true },
    }),
    prisma.coachClient.count({
      where: { clientId: userId, status: "accepted" },
    }),
    prisma.coachClient.count({
      where: { clientId: userId, status: "pending" },
    }),
  ]);

  return {
    isCoach: user?.isCoach ?? false,
    isClient: clientCount > 0,
    pendingInvites,
  };
}
