import { Hono } from "hono"
import { z } from "zod"
import { Octokit } from "@octokit/core"
import * as Sentry from "@sentry/cloudflare"
import type { AppEnv } from "../types"
import { success, error } from "../lib/response"
import { buildFeedbackIssue } from "../lib/feedback-issue"

export const feedbackRoutes = new Hono<AppEnv>()

const FeedbackBody = z.object({
  message: z.string().min(1).max(10_000),
  name: z.string().max(200).optional(),
  email: z.string().email().max(200).optional(),
  url: z.string().url().max(2048),
  eventID: z.string().min(1).max(200),
  sentryUrl: z.string().url().max(2048),
})

// POST /v1/feedback — auth-required (mounted under the /v1/* auth middleware)
feedbackRoutes.post("/", async (c) => {
  const userId = c.get("userId")

  let parsed: z.infer<typeof FeedbackBody>
  try {
    parsed = FeedbackBody.parse(await c.req.json())
  } catch (err) {
    return error(c, "validation_error", err instanceof z.ZodError ? err.issues.map((e) => e.message).join(", ") : "Invalid body", 400)
  }

  const token = c.env.GITHUB_FEEDBACK_TOKEN
  const repo = c.env.GITHUB_FEEDBACK_REPO
  if (!token || !repo) {
    return success(c, { ok: true, issueUrl: null, note: "github_bridge_not_configured" })
  }

  const issue = buildFeedbackIssue({ ...parsed, userId })

  const [owner, repoName] = repo.split("/")
  if (!owner || !repoName) {
    return error(c, "config_error", `GITHUB_FEEDBACK_REPO must be in 'owner/repo' form, got '${repo}'`, 500)
  }

  const octokit = new Octokit({ auth: token })

  try {
    const res = await octokit.request("POST /repos/{owner}/{repo}/issues", {
      owner,
      repo: repoName,
      title: issue.title,
      body: issue.body,
      labels: issue.labels,
    })
    return success(c, { ok: true, issueUrl: res.data.html_url })
  } catch (err) {
    Sentry.captureException(err, {
      tags: { route: "/v1/feedback", github_repo: repo },
      extra: { eventID: parsed.eventID, url: parsed.url },
    })
    return error(c, "github_error", "Failed to create GitHub issue", 500)
  }
})
