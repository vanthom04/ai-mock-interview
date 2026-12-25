import type { db } from "@/db/client"

import { and, desc, eq, inArray, lt, notExists, sql } from "drizzle-orm"

import { cvDocuments, interviewSessions } from "@/db/schema"

const UNFINISHED_STATUSES = ["DRAFT", "READY", "IN_PROGRESS"] as const

type ParsedValues = Pick<
  typeof cvDocuments.$inferInsert,
  "rawText" | "profile" | "profileSchemaVersion" | "profilePromptVersion" | "profileModelId"
>

export const createCvRepository = (database: typeof db) => {
  const stillProcessing = (cvId: string) =>
    and(eq(cvDocuments.id, cvId), eq(cvDocuments.parseStatus, "PROCESSING"))

  return {
    // Luôn lọc theo chủ sở hữu: CV của người khác coi như không tồn tại
    async findOwned(cvId: string, userId: string) {
      const [cv] = await database
        .select()
        .from(cvDocuments)
        .where(and(eq(cvDocuments.id, cvId), eq(cvDocuments.userId, userId)))
      return cv
    },

    listOwned(userId: string, limit: number, cursor?: string) {
      const {
        id,
        createdAt,
        originalFileName,
        fileType,
        fileSizeBytes,
        parseStatus,
        parseErrorCode
      } = cvDocuments
      // Giữ độ chính xác micro giây của PostgreSQL, kể cả khi CV cuối trang đã bị xóa.
      const before = cursor
        ? sql`(${createdAt}, ${id}) < (timestamptz 'epoch' + ${cursor.slice(0, 16)}::bigint * interval '1 microsecond', ${cursor.slice(17)}::uuid)`
        : undefined
      return database
        .select({
          id,
          originalFileName,
          fileType,
          fileSizeBytes,
          parseStatus,
          parseErrorCode,
          createdAt,
          cursor: sql<string>`(extract(epoch from ${createdAt}) * 1000000)::bigint::text || '_' || ${id}::text`
        })
        .from(cvDocuments)
        .where(and(eq(cvDocuments.userId, userId), before))
        .orderBy(desc(createdAt), desc(id))
        .limit(limit + 1)
    },

    async create(values: typeof cvDocuments.$inferInsert) {
      const [cv] = await database.insert(cvDocuments).values(values).returning()
      if (cv === undefined) throw new Error("Insert CV returned no row")
      return cv
    },

    /** Gỡ dòng vừa tạo khi upload lỗi. */
    async discard(cvId: string) {
      await database.delete(cvDocuments).where(eq(cvDocuments.id, cvId))
    },

    // Một câu lệnh để không xóa CV đang gắn với phiên chưa kết thúc
    async removeUnused(cvId: string, userId: string) {
      const unfinished = database
        .select({ id: interviewSessions.id })
        .from(interviewSessions)
        .where(
          and(
            eq(interviewSessions.cvId, cvId),
            inArray(interviewSessions.status, UNFINISHED_STATUSES)
          )
        )
      const [removed] = await database
        .delete(cvDocuments)
        .where(and(eq(cvDocuments.id, cvId), eq(cvDocuments.userId, userId), notExists(unfinished)))
        .returning({ storageKey: cvDocuments.storageKey })
      return removed
    },

    async markReady(cvId: string, values: ParsedValues) {
      await database.transaction(async (tx) => {
        const updated = await tx
          .update(cvDocuments)
          .set({ ...values, parseStatus: "READY", parsedAt: sql`now()` })
          .where(stillProcessing(cvId))
          .returning({ id: cvDocuments.id })
        if (updated.length === 0) return

        // Phiên đang chờ CV này chuyển sang READY
        await tx
          .update(interviewSessions)
          .set({ status: "READY", version: sql`${interviewSessions.version} + 1` })
          .where(and(eq(interviewSessions.cvId, cvId), eq(interviewSessions.status, "DRAFT")))
      })
    },

    async markFailed(cvId: string, parseErrorCode: string) {
      await database
        .update(cvDocuments)
        .set({ parseStatus: "FAILED", parseErrorCode })
        .where(stillProcessing(cvId))
    },

    /** Job trong bộ nhớ mất khi restart: CV kẹt quá 10 phút coi như lỗi. */
    async failStale() {
      await database
        .update(cvDocuments)
        .set({ parseStatus: "FAILED", parseErrorCode: "CV_PARSE_FAILED" })
        .where(
          and(
            eq(cvDocuments.parseStatus, "PROCESSING"),
            lt(cvDocuments.createdAt, sql`now() - interval '10 minutes'`)
          )
        )
    }
  }
}

export type CvRepository = ReturnType<typeof createCvRepository>
