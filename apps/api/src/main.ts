import { env } from "@/config/env"
import { buildApp } from "@/app"
import { closeDatabase } from "@/db/client"

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled rejection: ", reason)
  process.exit(1)
})

process.on("uncaughtException", (error) => {
  console.error("Uncaught exception:", error)
  process.exit(1)
})

const main = async () => {
  const app = await buildApp()

  const shutdown = async (signal: string) => {
    app.log.info({ signal }, "Shutdown signal received")

    const forceTimer = setTimeout(() => {
      app.log.error("Graceful shutdown timed out — forcing exit")
      process.exit(1)
    }, 10_000)
    forceTimer.unref()

    try {
      await app.close()
      await closeDatabase()
      app.log.info("Shutdown complete ✓")
      clearTimeout(forceTimer)
      process.exit(0)
    } catch (err) {
      app.log.error({ err }, "Error during shutdown")
      process.exit(1)
    }
  }

  process.on("SIGTERM", () => void shutdown("SIGTERM"))
  process.on("SIGINT", () => void shutdown("SIGINT"))

  try {
    await app.listen({ port: env.PORT, host: env.HOST })
  } catch (err) {
    app.log.error(err, "Failed to start server")
    process.exit(1)
  }
}

void main()
