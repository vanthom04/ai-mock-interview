import { sql } from "drizzle-orm"
import {
  boolean,
  check,
  jsonb,
  numeric,
  pgTable,
  smallint,
  text,
  uniqueIndex,
  uuid
} from "drizzle-orm/pg-core"

import { createdAtColumn } from "./timestamp-columns"
import { interviewSessions } from "./interview-sessions"

import type { JsonObject } from "./json-types"

// Chỉ lưu báo cáo đã qua kiểm định. Retry tạo bản ghi mới, bản cũ đặt is_current = false
export const evaluationReports = pgTable(
  "evaluation_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => interviewSessions.id, { onDelete: "cascade" }),
    isCurrent: boolean("is_current").notNull().default(true),
    overallScore: numeric("overall_score", { precision: 3, scale: 1, mode: "number" }).notNull(),
    // Hiển thị như lưu ý, không dùng để chỉnh điểm
    confidence: numeric("confidence", { precision: 3, scale: 2, mode: "number" }).notNull(),
    rubricVersion: text("rubric_version").notNull(),
    report: jsonb("report").$type<JsonObject>().notNull(),
    reportSchemaVersion: smallint("report_schema_version").notNull(),
    promptVersion: text("prompt_version").notNull(),
    modelId: text("model_id").notNull(),
    createdAt: createdAtColumn()
  },
  (table) => [
    check("evaluation_reports_overall_score_chk", sql`${table.overallScore} BETWEEN 0 AND 10`),
    check("evaluation_reports_confidence_chk", sql`${table.confidence} BETWEEN 0 AND 1`),
    // Một báo cáo hiện hành mỗi phiên
    uniqueIndex("evaluation_reports_one_current_per_session_uq")
      .on(table.sessionId)
      .where(sql`${table.isCurrent}`)
  ]
)
