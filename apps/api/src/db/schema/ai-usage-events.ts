import { bigint, index, integer, numeric, pgTable, text, uuid } from "drizzle-orm/pg-core"

import { aiTaskEnum } from "./enums"
import { userProfiles } from "./user-profiles"
import { createdAtColumn } from "./timestamp-columns"
import { interviewSessions } from "./interview-sessions"

// Log chi phí theo phiên, task, provider. Chỉ ghi, không dùng trong luồng nghiệp vụ
export const aiUsageEvents = pgTable(
  "ai_usage_events",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    userId: uuid("user_id")
      .notNull()
      .references(() => userProfiles.userId, { onDelete: "cascade" }),
    // NULL với tác vụ ngoài phiên (parse CV, tóm tắt JD)
    sessionId: uuid("session_id").references(() => interviewSessions.id, { onDelete: "cascade" }),
    task: aiTaskEnum("task").notNull(),
    provider: text("provider").notNull(),
    modelId: text("model_id").notNull(),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    audioSeconds: numeric("audio_seconds", { precision: 8, scale: 2, mode: "number" }),
    characters: integer("characters"),
    latencyMs: integer("latency_ms").notNull(),
    estimatedCostUsd: numeric("estimated_cost_usd", { precision: 10, scale: 6, mode: "number" }),
    outcome: text("outcome").notNull(),
    createdAt: createdAtColumn()
  },
  (table) => [
    index("ai_usage_events_session_idx").on(table.sessionId),
    index("ai_usage_events_created_idx").on(table.createdAt)
  ]
)
