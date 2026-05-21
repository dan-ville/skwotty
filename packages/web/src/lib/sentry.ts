import * as Sentry from "@sentry/react"
import { composeSentryUrl, postFeedback } from "./feedback"

const SENTRY_DSN = import.meta.env.VITE_SENTRY_DSN

export function initSentry() {
  if (!SENTRY_DSN) {
    throw new Error("SENTRY_DSN is not defined in environment variables")
  }

  Sentry.init({
    dsn: SENTRY_DSN,
    environment: import.meta.env.MODE,
    release: `skwotty-web@${__APP_VERSION__}`,
    integrations: [
      Sentry.browserTracingIntegration(),
      Sentry.replayIntegration({
        maskAllText: false,
        blockAllMedia: false,
      }),
      Sentry.consoleLoggingIntegration({ levels: ["log", "warn", "error"] }),
      Sentry.feedbackIntegration({
        autoInject: true,
        enableScreenshot: true,
        colorScheme: "system",
        showName: false,
        showEmail: false,
        useSentryUser: { email: "email", name: "username" },
        themeLight: { accentBackground: "#3b82f6" },
        themeDark: { accentBackground: "#3b82f6" },
        onSubmitSuccess: (data: { message: string; name: string; email: string }, eventId: string) => {
          const sessionId = localStorage.getItem("skwotty_session")
          if (!sessionId) return  // anonymous: Sentry captured it, but no GitHub issue
          const orgSlug = import.meta.env.VITE_SENTRY_ORG_SLUG ?? ""
          const projectSlug = import.meta.env.VITE_SENTRY_PROJECT_SLUG ?? ""
          const sentryUrl = composeSentryUrl({ orgSlug, projectSlug, eventID: eventId })
          if (!sentryUrl) {
            Sentry.addBreadcrumb({
              category: "feedback-bridge",
              level: "warning",
              message: "VITE_SENTRY_ORG_SLUG or VITE_SENTRY_PROJECT_SLUG missing — skipping GitHub bridge",
            })
            return
          }
          const apiUrl = import.meta.env.VITE_API_URL || "https://skwotty-api.dvillegaspro.workers.dev"
          postFeedback(
            {
              message: data.message,
              name: data.name || undefined,
              email: data.email || undefined,
              url: window.location.href,
              eventID: eventId,
              sentryUrl,
            },
            { apiUrl, sessionId },
          )  // fire-and-forget
        },
      }),
    ],
    tracesSampleRate: 1.0,
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 1.0,
    enableLogs: true,

    beforeSend(event) {
      // Add browser info for debugging Brave-specific issues
      const nav = navigator as any
      event.tags = {
        ...event.tags,
        brave: !!nav.brave ? "true" : "false",
        mobile: /Mobi|Android/i.test(navigator.userAgent) ? "true" : "false",
      }
      return event
    },
  })

  // Test log to verify Sentry pipeline — remove after confirming
  Sentry.logger.info("Sentry initialized successfully", { log_source: "sentry_test" })
}

export { Sentry }
