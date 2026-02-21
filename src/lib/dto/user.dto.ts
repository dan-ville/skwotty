import { z } from "zod";
import { UNIT_SYSTEMS } from "@/lib/constants";

export const updateSettingsDto = z.object({
  name: z.string().min(1, "Name is required").optional(),
  unitSystem: z.enum(UNIT_SYSTEMS).optional(),
  defaultRestSec: z.number().min(0).max(600).optional(),
  showRpe: z.boolean().optional(),
  showRir: z.boolean().optional(),
  bodyweight: z.number().positive().nullable().optional(),
  defaultRepsMin: z.number().min(1).max(100).optional(),
  defaultRepsMax: z.number().min(1).max(100).optional(),
  defaultSets: z.number().min(1).max(20).optional(),
  isCoach: z.boolean().optional(),
});

export type UpdateSettingsDto = z.infer<typeof updateSettingsDto>;

export const changePasswordDto = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: z.string().min(6, "New password must be at least 6 characters"),
});

export type ChangePasswordDto = z.infer<typeof changePasswordDto>;
