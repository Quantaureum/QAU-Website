import * as Sentry from "@sentry/nextjs"

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./sentry.server.config")
    // Keep the explorer transaction index moving without visitor traffic
    // (production servers only; opt out via EXPLORER_BACKGROUND_INDEX=off).
    const { startBackgroundIndexFromEnv } = await import(
      "./src/lib/explorer/backgroundIndex"
    )
    startBackgroundIndexFromEnv()
  }

  if (process.env.NEXT_RUNTIME === "edge") {
    await import("./sentry.edge.config")
  }
}

export const onRequestError = Sentry.captureRequestError
