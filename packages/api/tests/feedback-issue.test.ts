import { describe, it, expect } from "vitest"
import { buildFeedbackIssue } from "../src/lib/feedback-issue"

describe("buildFeedbackIssue", () => {
  const base = {
    message: "Save button doesn't work on the planned workout page",
    url: "https://skwotty.vercel.app/workout/abc-123/edit",
    eventID: "evt_abc",
    sentryUrl: "https://daniel-villegas.sentry.io/issues/feedback/?projectSlug=skwotty-web&eventId=evt_abc",
    userId: "user_xyz",
  }

  it("uses the first 60 chars of the message in the title with the [Feedback] prefix", () => {
    const out = buildFeedbackIssue(base)
    expect(out.title).toBe("[Feedback] Save button doesn't work on the planned workout p")
  })

  it("keeps short messages intact (no truncation)", () => {
    const out = buildFeedbackIssue({ ...base, message: "Typo on /about" })
    expect(out.title).toBe("[Feedback] Typo on /about")
  })

  it("collapses newlines in the title to spaces", () => {
    const out = buildFeedbackIssue({ ...base, message: "Line one\nLine two\nLine three" })
    expect(out.title).toBe("[Feedback] Line one Line two Line three")
  })

  it("trims trailing whitespace on the title", () => {
    const out = buildFeedbackIssue({ ...base, message: "Hi   " })
    expect(out.title).toBe("[Feedback] Hi")
  })

  it("returns the `user-feedback` label", () => {
    expect(buildFeedbackIssue(base).labels).toEqual(["user-feedback"])
  })

  it("renders identity, page, sentry link, and message in the body", () => {
    const out = buildFeedbackIssue({ ...base, name: "Jane", email: "jane@example.com" })
    expect(out.body).toContain("**Submitted by:** Jane <jane@example.com>")
    expect(out.body).toContain("**User ID:** user_xyz")
    expect(out.body).toContain(`**Page:** ${base.url}`)
    expect(out.body).toContain(`**Sentry feedback (with screenshot + session replay):** ${base.sentryUrl}`)
    expect(out.body).toContain(base.message)
  })

  it("falls back to email-only when name is missing", () => {
    const out = buildFeedbackIssue({ ...base, email: "jane@example.com" })
    expect(out.body).toContain("**Submitted by:** jane@example.com")
  })

  it('falls back to "anonymous" when neither name nor email is set', () => {
    const out = buildFeedbackIssue(base)
    expect(out.body).toContain("**Submitted by:** anonymous")
  })

  it("preserves multi-line user messages in the body unchanged", () => {
    const message = "Steps:\n1. Open app\n2. Click save\n3. Nothing happens"
    const out = buildFeedbackIssue({ ...base, message })
    expect(out.body).toContain(message)
  })
})
