import { describe, it, expect } from "vitest"
import { composeSentryUrl } from "../feedback"

describe("composeSentryUrl", () => {
  it("builds the canonical Sentry feedback URL", () => {
    const url = composeSentryUrl({
      orgSlug: "daniel-villegas",
      projectSlug: "skwotty-web",
      eventID: "evt_abc123",
    })
    expect(url).toBe(
      "https://daniel-villegas.sentry.io/issues/feedback/?projectSlug=skwotty-web&eventId=evt_abc123",
    )
  })

  it("URL-encodes the projectSlug and eventID", () => {
    const url = composeSentryUrl({
      orgSlug: "my-org",
      projectSlug: "weird name",
      eventID: "evt with spaces",
    })
    expect(url).toContain("projectSlug=weird%20name")
    expect(url).toContain("eventId=evt%20with%20spaces")
  })

  it("returns null when orgSlug is missing", () => {
    const url = composeSentryUrl({
      orgSlug: "",
      projectSlug: "skwotty-web",
      eventID: "evt_abc",
    })
    expect(url).toBeNull()
  })

  it("returns null when projectSlug is missing", () => {
    const url = composeSentryUrl({
      orgSlug: "daniel-villegas",
      projectSlug: "",
      eventID: "evt_abc",
    })
    expect(url).toBeNull()
  })
})
