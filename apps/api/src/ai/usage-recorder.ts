import type { AiTask } from "@mock-interview/contracts"
import type { db } from "@/db/client"
import type { UsageListener } from "./ports/llm-port"

import { aiUsageEvents } from "@/db/schema"

export type UsageRecorder = (userId: string, task: AiTask, sessionId?: string) => UsageListener

export const createUsageRecorder =
  (database: typeof db, logger: { warn: (message: string) => void }): UsageRecorder =>
  (userId, task, sessionId) =>
  async (attempt) => {
    try {
      await database.insert(aiUsageEvents).values({
        userId,
        sessionId: sessionId ?? null,
        task,
        provider: attempt.provider,
        modelId: attempt.modelId,
        inputTokens: attempt.inputTokens,
        outputTokens: attempt.outputTokens,
        latencyMs: attempt.latencyMs,
        outcome: attempt.outcome,
        estimatedCostUsd: null
      })
    } catch {
      // Không ghi lỗi gốc vì lỗi truy vấn có thể chứa dữ liệu nhạy cảm.
      logger.warn("Không ghi được thống kê AI")
    }
  }
