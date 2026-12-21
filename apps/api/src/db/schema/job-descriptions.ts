import { sql } from "drizzle-orm"
import { check, index, jsonb, pgTable, smallint, text, unique, uuid } from "drizzle-orm/pg-core"

import { userProfiles } from "./user-profiles"
import { createdAtColumn, updatedAtColumn } from "./timestamp-columns"

import type { JdSummary } from "@mock-interview/contracts"

// Tóm tắt JD sinh đồng bộ khi tạo, nên bản ghi chỉ tồn tại khi đã có summary hợp lệ
export const jobDescriptions = pgTable(
  "job_descriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => userProfiles.userId, { onDelete: "cascade" }),
    title: text("title"),
    rawText: text("raw_text").notNull(),
    summary: jsonb("summary").$type<JdSummary>().notNull(),
    summarySchemaVersion: smallint("summary_schema_version").notNull(),
    summaryPromptVersion: text("summary_prompt_version").notNull(),
    summaryModelId: text("summary_model_id").notNull(),
    createdAt: createdAtColumn(),
    updatedAt: updatedAtColumn()
  },
  (table) => [
    check(
      "job_descriptions_title_len_chk",
      sql`${table.title} IS NULL OR char_length(${table.title}) <= 120`
    ),
    // Giới hạn 20.000 ký tự sau làm sạch (Bảng 3.1)
    check(
      "job_descriptions_raw_text_len_chk",
      sql`char_length(${table.rawText}) BETWEEN 1 AND 20000`
    ),
    // Đích của khóa ngoại kiểm tra chủ sở hữu từ interview_sessions
    unique("job_descriptions_id_user_uq").on(table.id, table.userId),
    index("job_descriptions_user_created_idx").on(table.userId, table.createdAt.desc())
  ]
)
