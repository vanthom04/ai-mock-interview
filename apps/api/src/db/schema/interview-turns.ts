import { sql } from "drizzle-orm"
import {
  check,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  smallint,
  text,
  timestamp,
  unique,
  uuid
} from "drizzle-orm/pg-core"

import { interviewSessions } from "./interview-sessions"
import { createdAtColumn, updatedAtColumn } from "./timestamp-columns"
import { turnKindEnum, turnNextActionEnum, turnStatusEnum } from "./enums"

import type { JsonObject } from "./json-types"

// Mỗi lượt gồm một câu hỏi và câu trả lời, lưu theo thứ tự bất biến
export const interviewTurns = pgTable(
  "interview_turns",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => interviewSessions.id, { onDelete: "cascade" }),
    sequenceNo: integer("sequence_no").notNull(),
    // Câu chính mà lượt này thuộc về; follow-up dùng chung số với câu chính
    mainQuestionNo: smallint("main_question_no").notNull(),
    kind: turnKindEnum("kind").notNull(),
    questionText: text("question_text").notNull(),
    questionMeta: jsonb("question_meta").$type<JsonObject>().notNull(),
    askedAt: timestamp("asked_at", { withTimezone: true }).notNull(),
    status: turnStatusEnum("status").notNull().default("AWAITING_ANSWER"),
    answerText: text("answer_text"),
    answerStartedAt: timestamp("answer_started_at", { withTimezone: true }),
    answeredAt: timestamp("answered_at", { withTimezone: true }),
    sttConfidence: real("stt_confidence"),
    // Chỉ có khi phiên bật store_audio
    audioStorageKey: text("audio_storage_key"),
    audioDurationMs: integer("audio_duration_ms"),
    quickEvaluation: jsonb("quick_evaluation").$type<JsonObject>(),
    // Quyết định cuối của Orchestrator sau lượt này
    nextAction: turnNextActionEnum("next_action"),
    createdAt: createdAtColumn(),
    updatedAt: updatedAtColumn()
  },
  (table) => [
    unique("interview_turns_session_sequence_uq").on(table.sessionId, table.sequenceNo),
    check("interview_turns_sequence_no_chk", sql`${table.sequenceNo} > 0`),
    check("interview_turns_main_question_no_chk", sql`${table.mainQuestionNo} > 0`),
    check(
      "interview_turns_stt_confidence_chk",
      sql`${table.sttConfidence} IS NULL OR ${table.sttConfidence} BETWEEN 0 AND 1`
    ),
    check(
      "interview_turns_audio_duration_chk",
      sql`${table.audioDurationMs} IS NULL OR ${table.audioDurationMs} >= 0`
    ),
    check(
      "interview_turns_answered_has_text_chk",
      sql`${table.status} <> 'ANSWERED' OR ${table.answerText} IS NOT NULL`
    ),
    // Đếm follow-up theo câu chính để áp giới hạn
    index("interview_turns_session_main_question_idx").on(table.sessionId, table.mainQuestionNo)
  ]
)
