import {
  pgTable,
  uuid,
  text,
  integer,
  jsonb,
  smallint,
  timestamp,
  index,
  check,
  unique
} from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"

import { userProfiles } from "./user-profiles"
import { cvFileTypeEnum, parseStatusEnum } from "./enums"
import { createdAtColumn, updatedAtColumn } from "./timestamp-columns"

import type { CandidateProfile } from "@mock-interview/contracts"

export const cvDocuments = pgTable(
  "cv_documents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => userProfiles.userId, { onDelete: "cascade" }),
    // Chỉ để hiển thị, không dùng làm khóa lưu trữ
    originalFileName: text("original_file_name").notNull(),
    fileType: cvFileTypeEnum("file_type").notNull(),
    fileSizeBytes: integer("file_size_bytes").notNull(),
    // Khóa trong Neon Object Storage: users/{userId}/cvs/{cvId}.{ext}
    storageKey: text("storage_key").notNull().unique(),
    parseStatus: parseStatusEnum("parse_status").notNull().default("PROCESSING"),
    parseErrorCode: text("parse_error_code"),
    rawText: text("raw_text"),
    profile: jsonb("profile").$type<CandidateProfile>(),
    profileSchemaVersion: smallint("profile_schema_version"),
    profilePromptVersion: text("profile_prompt_version"),
    profileModelId: text("profile_model_id"),
    parsedAt: timestamp("parsed_at", { withTimezone: true }),
    createdAt: createdAtColumn(),
    updatedAt: updatedAtColumn()
  },
  (table) => [
    check("cv_documents_file_name_len_chk", sql`char_length(${table.originalFileName}) <= 255`),
    // Giới hạn 5 MB (Bảng 3.1)
    check("cv_documents_file_size_chk", sql`${table.fileSizeBytes} BETWEEN 1 AND 5242880`),
    check(
      "cv_documents_ready_has_data_chk",
      sql`${table.parseStatus} <> 'READY' OR (${table.rawText} IS NOT NULL AND ${table.profile} IS NOT NULL)`
    ),
    // Đích của khóa ngoại kiểm tra chủ sở hữu từ interview_sessions
    unique("cv_documents_id_user_uq").on(table.id, table.userId),
    index("cv_documents_user_created_idx").on(table.userId, table.createdAt.desc())
  ]
)
