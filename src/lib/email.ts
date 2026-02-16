import { Resend } from "resend";

const resend = new Resend(process.env.RESEND_API_KEY);

const FROM_ADDRESS = "Skwotty <onboarding@resend.dev>";

export async function sendCoachingInviteEmail(
  to: string,
  coachName: string,
  isNewUser: boolean,
  token?: string
) {
  const subject = `${coachName} wants to coach you on Skwotty`;

  const body = isNewUser
    ? `<h2>${coachName} wants to coach you on Skwotty!</h2>
       <p>Sign up to get started with your personalized training program.</p>
       <p><a href="${process.env.NEXTAUTH_URL}/register?invite=${token}" style="display:inline-block;padding:12px 24px;background:#6366f1;color:#fff;text-decoration:none;border-radius:8px;font-weight:600;">Create Account</a></p>
       <p style="color:#888;font-size:14px;">Already have an account? Just log in — the invite will be applied automatically.</p>`
    : `<h2>You've been invited by ${coachName}</h2>
       <p>${coachName} has invited you as a coaching client on Skwotty.</p>
       <p><a href="${process.env.NEXTAUTH_URL}/coaching" style="display:inline-block;padding:12px 24px;background:#6366f1;color:#fff;text-decoration:none;border-radius:8px;font-weight:600;">View Invitation</a></p>`;

  try {
    await resend.emails.send({
      from: FROM_ADDRESS,
      to,
      subject,
      html: body,
    });
  } catch (error) {
    console.error("Failed to send coaching invite email:", error);
  }
}

export async function sendPasswordResetEmail(to: string, token: string) {
  const resetUrl = `${process.env.NEXTAUTH_URL}/reset-password?token=${token}`;

  try {
    await resend.emails.send({
      from: FROM_ADDRESS,
      to,
      subject: "Reset your Skwotty password",
      html: `<h2>Password Reset</h2>
        <p>We received a request to reset your password. Click the button below to choose a new one.</p>
        <p><a href="${resetUrl}" style="display:inline-block;padding:12px 24px;background:#6366f1;color:#fff;text-decoration:none;border-radius:8px;font-weight:600;">Reset Password</a></p>
        <p style="color:#888;font-size:14px;">This link expires in 1 hour. If you didn't request this, you can safely ignore this email.</p>`,
    });
  } catch (error) {
    console.error("Failed to send password reset email:", error);
  }
}
