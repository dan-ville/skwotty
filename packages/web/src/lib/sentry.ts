import * as Sentry from "@sentry/react"

const SENTRY_DSN = import.meta.env.VITE_SENTRY_DSN

export function initSentry() {
  if (!SENTRY_DSN) return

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
    ],
    tracesSampleRate: 1.0,
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 1.0,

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
}

export { Sentry }
