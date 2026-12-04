import type { db } from "@/db/client"
import type { SessionEndReason, TurnNextAction } from "@mock-interview/contracts"

import { and, asc, count, eq, gte, inArray, sql } from "drizzle-orm"

import { interviewSessions, interviewTurns } from "@/db/schema"

type SessionRow = typeof interviewSessions.$inferSelect
type NewTurn = Omit<typeof interviewTurns.$inferInsert, "sessionId">
type SessionVersion = Pick<SessionRow, "id" | "version">

interface SessionEnd {
  endReason: SessionEndReason
  endedAt: Date
}

interface Answer {
  turnId: string
  answerText: string
  quickEvaluation: Record<string, unknown> | null
  nextAction: TurnNextAction
}

export const createInterviewRepository = (database: typeof db) => {
  type Transaction = Parameters<Parameters<typeof database.transaction>[0]>[0]

  // Optimistic concurrency: chỉ đổi khi phiên chưa bị request khác đổi trước
  const advance = async (
    tx: Transaction,
    session: SessionVersion,
    from: SessionRow["status"][],
    values: Partial<typeof interviewSessions.$inferInsert>
  ) => {
    const updated = await tx
      .update(interviewSessions)
      .set({ ...values, version: session.version + 1 })
      .where(
        and(
          eq(interviewSessions.id, session.id),
          eq(interviewSessions.version, session.version),
          inArray(interviewSessions.status, from)
        )
      )
      .returning({ id: interviewSessions.id })
    return updated.length > 0
  }

  const interruptPending = (tx: Transaction, sessionIds: string[]) =>
    tx
      .update(interviewTurns)
      .set({ status: "INTERRUPTED" })
      .where(
        and(
          inArray(interviewTurns.sessionId, sessionIds),
          eq(interviewTurns.status, "AWAITING_ANSWER")
        )
      )

  return {
    async create(values: typeof interviewSessions.$inferInsert) {
      const [session] = await database.insert(interviewSessions).values(values).returning()

      if (session === undefined) throw new Error("Insert interview session returned no row")
      return session
    },

    async find(sessionId: string, userId: string) {
      const [session] = await database
        .select()
        .from(interviewSessions)
        .where(and(eq(interviewSessions.id, sessionId), eq(interviewSessions.userId, userId)))
      if (session === undefined) return undefined

      const turns = await database
        .select()
        .from(interviewTurns)
        .where(eq(interviewTurns.sessionId, sessionId))
        .orderBy(asc(interviewTurns.sequenceNo))
      return { session, turns }
    },

    /** Phiên bỏ dở đã quá giờ không được chặn phiên mới. */
    async closeExpired(userId: string) {
      const deadline = sql`${interviewSessions.startedAt} + ${interviewSessions.durationMinutes} * interval '1 minute'`
      await database.transaction(async (tx) => {
        const closed = await tx
          .update(interviewSessions)
          .set({
            status: "COMPLETING",
            endReason: "TIME_LIMIT",
            endedAt: deadline,
            version: sql`${interviewSessions.version} + 1`
          })
          .where(
            and(
              eq(interviewSessions.userId, userId),
              eq(interviewSessions.status, "IN_PROGRESS"),
              sql`${deadline} <= now()`
            )
          )
          .returning({ id: interviewSessions.id })
        if (closed.length > 0) {
          await interruptPending(
            tx,
            closed.map((row) => row.id)
          )
        }
      })
    },

    async countStartedSince(userId: string, since: Date) {
      const [row] = await database
        .select({ total: count() })
        .from(interviewSessions)
        .where(and(eq(interviewSessions.userId, userId), gte(interviewSessions.startedAt, since)))
      return row?.total ?? 0
    },

    start(session: SessionVersion, snapshot: Record<string, unknown>, turn: NewTurn) {
      return database.transaction(async (tx) => {
        const started = await advance(tx, session, ["DRAFT", "READY"], {
          status: "IN_PROGRESS",
          startedAt: new Date(),
          contextSnapshot: snapshot
        })
        if (started) await tx.insert(interviewTurns).values({ ...turn, sessionId: session.id })
        return started
      })
    },

    saveAnswer(
      session: SessionVersion,
      { turnId, ...answer }: Answer,
      outcome: { next: NewTurn } | { end: SessionEnd }
    ) {
      return database.transaction(async (tx) => {
        // Đổi phiên trước để khóa dòng: hai câu trả lời đồng thời chỉ một cái qua được
        const changes = "end" in outcome ? { status: "COMPLETING" as const, ...outcome.end } : {}
        if (!(await advance(tx, session, ["IN_PROGRESS"], changes))) return false

        await tx
          .update(interviewTurns)
          .set({ ...answer, status: "ANSWERED", answeredAt: new Date() })
          .where(and(eq(interviewTurns.id, turnId), eq(interviewTurns.sessionId, session.id)))
        if ("next" in outcome) {
          await tx.insert(interviewTurns).values({ ...outcome.next, sessionId: session.id })
        }
        return true
      })
    },

    end(session: SessionVersion, end: SessionEnd) {
      return database.transaction(async (tx) => {
        const ended = await advance(tx, session, ["IN_PROGRESS"], { status: "COMPLETING", ...end })
        if (ended) await interruptPending(tx, [session.id])
        return ended
      })
    }
  }
}

export type InterviewRepository = ReturnType<typeof createInterviewRepository>
export type StoredSession = NonNullable<Awaited<ReturnType<InterviewRepository["find"]>>>
