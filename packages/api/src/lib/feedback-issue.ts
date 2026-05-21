export type FeedbackIssueInput = {
  message: string
  name?: string
  email?: string
  url: string
  eventID: string
  sentryUrl: string
  userId: string
}

export type FeedbackIssueOutput = {
  title: string
  body: string
  labels: string[]
}

const PREFIX = "[Feedback] "
const TITLE_MAX = 60

function buildTitle(message: string): string {
  const singleLine = message.replace(/\s+/g, " ").trim()
  const maxMessageLen = TITLE_MAX - PREFIX.length
  const truncated = singleLine.length > maxMessageLen ? singleLine.slice(0, maxMessageLen) : singleLine
  return `${PREFIX}${truncated}`
}

function buildSubmittedBy(input: FeedbackIssueInput): string {
  if (input.name && input.email) return `${input.name} <${input.email}>`
  if (input.name) return input.name
  if (input.email) return input.email
  return "anonymous"
}

export function buildFeedbackIssue(input: FeedbackIssueInput): FeedbackIssueOutput {
  const body = [
    `**Submitted by:** ${buildSubmittedBy(input)}`,
    `**User ID:** ${input.userId}`,
    `**Page:** ${input.url}`,
    `**Sentry feedback (with screenshot + session replay):** ${input.sentryUrl}`,
    "",
    "---",
    "",
    input.message,
  ].join("\n")

  return {
    title: buildTitle(input.message),
    body,
    labels: ["user-feedback"],
  }
}
