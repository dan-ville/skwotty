type SendInviteEmailArgs = {
  to: string
  coachName: string
  coachEmail: string
  inviteLink: string
  message: string
}

type EmailEnv = {
  RESEND_API_KEY?: string
  EMAIL_FROM?: string
}

/**
 * Sends a coaching invite email via Resend.
 * Falls back to console.log when RESEND_API_KEY isn't set (local dev / before secret is configured).
 */
export async function sendInviteEmail(args: SendInviteEmailArgs, env?: EmailEnv): Promise<void> {
  if (!env?.RESEND_API_KEY) {
    // eslint-disable-next-line no-console
    console.log("[email-stub: RESEND_API_KEY unset] sendInviteEmail", JSON.stringify(args, null, 2))
    return
  }

  const from = env.EMAIL_FROM ?? "Skwotty <onboarding@resend.dev>"
  const subject = `${args.coachName} invited you to Skwotty coaching`
  const personalNote = args.message?.trim()
    ? `<blockquote style="margin:16px 0;padding:12px 16px;border-left:3px solid #3b82f6;background:#f8fafc;color:#475569;font-style:italic;">${escapeHtml(args.message.trim())}</blockquote>`
    : ""
  const html = `<!doctype html>
<html><body style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0f172a;">
<h1 style="font-size:24px;font-weight:700;margin-bottom:8px;">${escapeHtml(args.coachName)} invited you to Skwotty</h1>
<p style="margin:8px 0 16px;color:#475569;">${escapeHtml(args.coachName)} (${escapeHtml(args.coachEmail)}) wants to coach you on Skwotty — accept to start receiving their programmed workouts.</p>
${personalNote}
<p style="margin:24px 0;"><a href="${args.inviteLink}" style="display:inline-block;background:#3b82f6;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;">Accept invite</a></p>
<p style="margin-top:16px;color:#64748b;font-size:13px;">Or open the link directly: <a href="${args.inviteLink}">${args.inviteLink}</a></p>
<p style="margin-top:32px;color:#94a3b8;font-size:12px;">If you didn't expect this invite, you can safely ignore this email.</p>
</body></html>`

  const text = [
    `${args.coachName} (${args.coachEmail}) invited you to Skwotty coaching.`,
    args.message?.trim() ? `\n"${args.message.trim()}"\n` : "",
    `Accept here: ${args.inviteLink}`,
  ].filter(Boolean).join("\n")

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
    },
    body: JSON.stringify({
      from,
      to: args.to,
      subject,
      html,
      text,
    }),
  })

  if (!res.ok) {
    const body = await res.text().catch(() => "")
    throw new Error(`Resend send failed (${res.status}): ${body}`)
  }
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}
