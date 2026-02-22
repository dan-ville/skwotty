import { NotFoundError } from "../errors";
import type { UpdateSettingsDto, ChangePasswordDto } from "../dto/user.dto";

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

export function createUserService(
  db: any,
  deps: {
    compare: (plain: string, hashed: string) => Promise<boolean>;
    hash: (plain: string, rounds: number) => Promise<string>;
  },
) {
  return {
    async getSettings(userId: string) {
      const user = await db.user.findUnique({
        where: { id: userId },
        select: settingsSelect,
      });

      if (!user) throw new NotFoundError("User");
      return user;
    },

    async updateSettings(userId: string, input: UpdateSettingsDto) {
      return db.user.update({
        where: { id: userId },
        data: input,
        select: settingsSelect,
      });
    },

    async changePassword(userId: string, input: ChangePasswordDto) {
      const user = await db.user.findUnique({
        where: { id: userId },
        select: { hashedPassword: true },
      });

      if (!user) throw new NotFoundError("User");

      const isValid = await deps.compare(input.currentPassword, user.hashedPassword);
      if (!isValid) {
        throw new Error("Current password is incorrect");
      }

      const hashedPassword = await deps.hash(input.newPassword, 12);

      await db.user.update({
        where: { id: userId },
        data: { hashedPassword },
      });
    },

    async getRoles(userId: string) {
      const [user, clientCount, pendingInvites] = await Promise.all([
        db.user.findUnique({
          where: { id: userId },
          select: { isCoach: true },
        }),
        db.coachClient.count({
          where: { clientId: userId, status: "accepted" },
        }),
        db.coachClient.count({
          where: { clientId: userId, status: "pending" },
        }),
      ]);

      return {
        isCoach: user?.isCoach ?? false,
        isClient: clientCount > 0,
        pendingInvites,
      };
    },
  };
}
