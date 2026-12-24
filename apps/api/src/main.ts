import { env } from "@/config/env"
import { buildApp } from "@/app"
import { closeDatabase, db } from "@/db/client"
import { createCvRepository } from "@/modules/cv/cv-repository"
import { createInterviewRepository } from "@/modules/interview/interview-repository"
import { serializeError } from "@/common/serialize-error"

const RECOVERY_INTERVAL_MS = 60_000

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled rejection: ", serializeError(reason))
  process.exit(1)
})

process.on("uncaughtException", (error) => {
  console.error("Uncaught exception:", serializeError(error))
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

    // Job phân tích CV nằm trong bộ nhớ nên phải dọn CV kẹt khi khởi động và định kỳ
    const cvRepository = createCvRepository(db)
    const interviews = createInterviewRepository(db)
    const recover = () => {
      interviews.closeExpired().catch((err: unknown) => {
        app.log.error({ err }, "Failed to close expired interviews")
      })
      cvRepository.failStale().catch((err: unknown) => {
        app.log.error({ err }, "Failed to recover stale CVs")
      })
    }
    recover()
    setInterval(recover, RECOVERY_INTERVAL_MS).unref()
  } catch (err) {
    app.log.error(err, "Failed to start server")
    process.exit(1)
  }
}

void main()
