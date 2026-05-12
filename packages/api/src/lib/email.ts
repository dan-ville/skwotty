type SendInviteEmailArgs = {
  to: string
  coachName: string
  coachEmail: string
  inviteLink: string
  message: string
}

/**
 * Sends a coaching invite email. Currently a console.log stub.
 * Replace with a real provider (Postmark/Resend/etc.) in a follow-up.
 */
export async function sendInviteEmail(args: SendInviteEmailArgs): Promise<void> {
  // eslint-disable-next-line no-console
  console.log("[email-stub] sendInviteEmail", JSON.stringify(args, null, 2))
}
