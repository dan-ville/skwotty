import { z } from "zod";

export const inviteClientDto = z.object({
  email: z.string().email("Invalid email address"),
});

export type InviteClientDto = z.infer<typeof inviteClientDto>;
