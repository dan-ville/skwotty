import * as Sentry from "@sentry/react"

export type SentryUrlInput = {
  orgSlug: string
  projectSlug: string
  eventID: string
}

export function composeSentryUrl(input: SentryUrlInput): string | null {
  if (!input.orgSlug || !input.projectSlug) return null
  const params = new URLSearchParams({
    projectSlug: input.projectSlug,
    eventId: input.eventID,
  })
  const paramsStr = params.toString().replace(/\+/g, "%20")
  return `https://${input.orgSlug}.sentry.io/issues/feedback/?${paramsStr}`
}

export type FeedbackPayload = {
  message: string
  name?: string
  email?: string
  url: string
  eventID: string
  sentryUrl: string
}

// Sentry SDK v10.51 has a double-merge bug in feedbackIntegration's autoInject
// path: _createActor → mergeOptions → _attachTo → mergeOptions, which causes
// our onSubmitSuccess to fire twice per submission. We dedupe by eventID here
// instead of restructuring around the bug.
const seenEventIDs = new Set<string>()
const DEDUPE_TTL_MS = 60_000

/**
 * Fire-and-forget POST to /v1/feedback. Resolves to the created issue URL on success,
 * null when the bridge is unconfigured or the call fails. Failures are logged as a
 * Sentry breadcrumb so we know if the bridge is broken — they never bubble up to the
 * user (the Sentry capture already succeeded; the GitHub issue is best-effort).
 *
 * Idempotent on `eventID` for ~60s to neutralize the Sentry SDK double-fire bug.
 */
export async function postFeedback(payload: FeedbackPayload, opts: {
  apiUrl: string
  sessionId: string
}): Promise<string | null> {
  if (seenEventIDs.has(payload.eventID)) {
    Sentry.addBreadcrumb({
      category: "feedback-bridge",
      level: "info",
      message: `Skipping duplicate POST for eventID ${payload.eventID}`,
    })
    return null
  }
  seenEventIDs.add(payload.eventID)
  setTimeout(() => seenEventIDs.delete(payload.eventID), DEDUPE_TTL_MS)

  try {
    const res = await fetch(`${opts.apiUrl}/v1/feedback`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${opts.sessionId}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    })
    if (!res.ok) {
      Sentry.addBreadcrumb({
        category: "feedback-bridge",
        level: "warning",
        message: `POST /v1/feedback failed with ${res.status}`,
      })
      return null
    }
    const json = (await res.json()) as { data?: { issueUrl?: string | null } }
    return json.data?.issueUrl ?? null
  } catch (err) {
    Sentry.addBreadcrumb({
      category: "feedback-bridge",
      level: "error",
      message: `POST /v1/feedback threw: ${err instanceof Error ? err.message : String(err)}`,
    })
    return null
  }
}
