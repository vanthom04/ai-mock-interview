import { sql } from "drizzle-orm"
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid
} from "drizzle-orm/pg-core"

import { cvDocuments } from "./cv-documents"
import { userProfiles } from "./user-profiles"
import { jobDescriptions } from "./job-descriptions"
import { createdAtColumn, updatedAtColumn } from "./timestamp-columns"
import {
  interviewRoleEnum,
  interviewTypeEnum,
  interviewLevelEnum,
  sessionStatusEnum,
  sessionEndReasonEnum,
  interviewLanguageEnum
} from "./enums"

import type { JsonObject } from "./json-types"

// Nguồn sự thật của vòng đời phiên
export const interviewSessions = pgTable(
  "interview_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => userProfiles.userId, { onDelete: "cascade" }),
    status: sessionStatusEnum("status").notNull().default("DRAFT"),

    // Tăng mỗi lần đổi trạng thái; cập nhật kèm điều kiện WHERE version = $n
    version: integer("version").notNull().default(1),
    role: interviewRoleEnum("role").notNull(),
    level: interviewLevelEnum("level").notNull(),
    interviewType: interviewTypeEnum("interview_type").notNull(),
    durationMinutes: smallint("duration_minutes").notNull(),
    language: interviewLanguageEnum("language").notNull(),
    maxQuestions: smallint("max_questions").notNull(),
    maxFollowUpsPerQuestion: smallint("max_follow_ups_per_question").notNull(),
    maxFollowUpsTotal: smallint("max_follow_ups_total").notNull(),
    storeAudio: boolean("store_audio").notNull().default(false),

    // NULL sau khi CV/JD bị xóa; nội dung đã được chụp trong context_snapshot
    cvId: uuid("cv_id").references(() => cvDocuments.id, { onDelete: "set null" }),
    jdId: uuid("jd_id").references(() => jobDescriptions.id, { onDelete: "set null" }),

    // Chụp khi READY -> IN_PROGRESS, không sửa sau đó
    contextSnapshot: jsonb("context_snapshot").$type<JsonObject>(),
    interviewPlan: jsonb("interview_plan").$type<JsonObject>(),

    // wsToken dùng một lần: chỉ lưu bản băm, tiêu thụ nguyên tử khi mở WebSocket
    wsTokenHash: text("ws_token_hash"),
    wsTokenExpiresAt: timestamp("ws_token_expires_at", { withTimezone: true }),
    startedAt: timestamp("started_at", { withTimezone: true }),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    endReason: sessionEndReasonEnum("end_reason"),
    failureCode: text("failure_code"),
    createdAt: createdAtColumn(),
    updatedAt: updatedAtColumn()
  },
  (table) => [
    // Chỉ kiểm tra CV/JD cùng chủ với phiên; SET NULL do khóa ngoại đơn ở cột lo.
    // Giữ NO ACTION: set null ở đây sẽ null cả user_id (NOT NULL)
    foreignKey({
      name: "interview_sessions_cv_owner_fk",
      columns: [table.cvId, table.userId],
      foreignColumns: [cvDocuments.id, cvDocuments.userId]
    }),
    foreignKey({
      name: "interview_sessions_jd_owner_fk",
      columns: [table.jdId, table.userId],
      foreignColumns: [jobDescriptions.id, jobDescriptions.userId]
    }),
    check(
      "interview_sessions_started_at_when_started_chk",
      sql`${table.status} NOT IN ('IN_PROGRESS', 'COMPLETING', 'COMPLETED', 'FAILED') OR ${table.startedAt} IS NOT NULL`
    ),
    check("interview_sessions_duration_chk", sql`${table.durationMinutes} IN (15, 30, 45)`),
    check("interview_sessions_max_questions_chk", sql`${table.maxQuestions} > 0`),
    check(
      "interview_sessions_max_follow_ups_chk",
      sql`${table.maxFollowUpsPerQuestion} >= 0 AND ${table.maxFollowUpsTotal} >= 0`
    ),
    check(
      "interview_sessions_ended_after_started_chk",
      sql`${table.endedAt} IS NULL OR ${table.startedAt} IS NULL OR ${table.endedAt} >= ${table.startedAt}`
    ),
    check(
      "interview_sessions_snapshot_when_started_chk",
      sql`${table.status} NOT IN ('IN_PROGRESS', 'COMPLETING', 'COMPLETED', 'FAILED') OR ${table.contextSnapshot} IS NOT NULL`
    ),
    check(
      "interview_sessions_end_reason_chk",
      sql`${table.status} NOT IN ('COMPLETING', 'COMPLETED') OR ${table.endReason} IS NOT NULL`
    ),
    // Lịch sử phiên (FR-10)
    index("interview_sessions_user_created_idx").on(table.userId, table.createdAt.desc()),
    // Đếm phiên theo ngày cho rate limit
    index("interview_sessions_user_started_idx")
      .on(table.userId, table.startedAt)
      .where(sql`${table.startedAt} IS NOT NULL`),
    // Mỗi người chỉ một phiên đang chạy
    uniqueIndex("interview_sessions_one_active_per_user_uq")
      .on(table.userId)
      .where(sql`${table.status} = 'IN_PROGRESS'`),
    // Job dọn phiên treo và khôi phục khi khởi động lại
    index("interview_sessions_active_status_idx")
      .on(table.status, table.updatedAt)
      .where(sql`${table.status} IN ('IN_PROGRESS', 'COMPLETING')`)
  ]
)
