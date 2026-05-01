import * as Sentry from "@sentry/react"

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
