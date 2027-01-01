import type { InterviewPlan } from "@mock-interview/contracts"
import type { db } from "@/db/client"

import { and, asc, count, eq, gte, inArray, sql } from "drizzle-orm"

import { interviewSessions, interviewTurns } from "@/db/schema"
import { ANSWER_GRACE_SECONDS, MIN_QUESTION_SECONDS } from "./domain/interview-limits"

type SessionRow = typeof interviewSessions.$inferSelect
type NewTurn = Omit<typeof interviewTurns.$inferInsert, "sessionId" | "askedAt">
type SessionVersion = Pick<SessionRow, "id" | "version">

const deadline = sql`${interviewSessions.startedAt} + ${interviewSessions.durationMinutes} * interval '1 minute'`
const expired = sql`${deadline} + ${ANSWER_GRACE_SECONDS} * interval '1 second' < statement_timestamp()`
const tooLateForQuestion = sql`${deadline} < statement_timestamp() + ${MIN_QUESTION_SECONDS} * interval '1 second'`
const databaseTime = sql`statement_timestamp()`.mapWith(interviewTurns.askedAt)
const returnedSessionState = {
  status: interviewSessions.status,
  version: interviewSessions.version,
  startedAt: interviewSessions.startedAt,
  endedAt: interviewSessions.endedAt,
  endReason: interviewSessions.endReason
}

export const createInterviewRepository = (database: typeof db) => {
  type Transaction = Parameters<Parameters<typeof database.transaction>[0]>[0]

  // Cả hai giao dịch đều giành quyền ghi bằng version, không giữ khóa lúc gọi AI.
  const advance = async (
    tx: Transaction,
    session: SessionVersion,
    phase: "answer" | "next" | "last"
  ) => {
    const finish = phase === "last" ? sql`true` : tooLateForQuestion
    const [updated] = await tx
      .update(interviewSessions)
      .set({
        version: session.version + 1,
        status: sql`case when ${finish} then 'COMPLETING'::session_status else ${interviewSessions.status} end`,
        endReason: sql`case when ${tooLateForQuestion} then 'TIME_LIMIT'::session_end_reason when ${finish} then 'QUESTION_LIMIT'::session_end_reason end`,
        endedAt: sql`case when ${finish} then least(${deadline}, statement_timestamp()) end`
      })
      .where(
        and(
          eq(interviewSessions.id, session.id),
          eq(interviewSessions.version, session.version),
          eq(interviewSessions.status, "IN_PROGRESS"),
          phase === "answer" ? sql`not (${expired})` : undefined
        )
      )
      .returning(returnedSessionState)
    return updated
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
      return database.transaction(
        async (tx) => {
          const [row] = await tx
            .select({ session: interviewSessions, now: databaseTime })
            .from(interviewSessions)
            .where(and(eq(interviewSessions.id, sessionId), eq(interviewSessions.userId, userId)))
          if (!row) return undefined
          const turns = await tx
            .select()
            .from(interviewTurns)
            .where(eq(interviewTurns.sessionId, sessionId))
            .orderBy(asc(interviewTurns.sequenceNo))
          return { ...row, turns }
        },
        { isolationLevel: "repeatable read", accessMode: "read only" }
      )
    },

    async hasActive(userId: string) {
      const [row] = await database
        .select({ id: interviewSessions.id })
        .from(interviewSessions)
        .where(
          and(eq(interviewSessions.userId, userId), eq(interviewSessions.status, "IN_PROGRESS"))
        )
      return row !== undefined
    },

    /** Phiên bỏ dở đã quá giờ không được chặn phiên mới. */
    async closeExpired(userId?: string) {
      return database.transaction(async (tx) => {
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
              userId === undefined ? undefined : eq(interviewSessions.userId, userId),
              eq(interviewSessions.status, "IN_PROGRESS"),
              expired
            )
          )
          .returning({ id: interviewSessions.id, version: interviewSessions.version })
        if (closed.length > 0) {
          await interruptPending(
            tx,
            closed.map((row) => row.id)
          )
        }
        return closed
      })
    },

    async countStartedSince(userId: string, since: Date) {
      const [row] = await database
        .select({ total: count() })
        .from(interviewSessions)
        .where(and(eq(interviewSessions.userId, userId), gte(interviewSessions.startedAt, since)))
      return row?.total ?? 0
    },

    start(
      session: SessionVersion,
      snapshot: Record<string, unknown>,
      interviewPlan: InterviewPlan,
      turn: NewTurn
    ) {
      return database.transaction(async (tx) => {
        const [started] = await tx
          .update(interviewSessions)
          .set({
            status: "IN_PROGRESS",
            version: session.version + 1,
            startedAt: sql`now()`,
            contextSnapshot: snapshot,
            interviewPlan
          })
          .where(
            and(
              eq(interviewSessions.id, session.id),
              eq(interviewSessions.version, session.version),
              inArray(interviewSessions.status, ["DRAFT", "READY"])
            )
          )
          .returning(returnedSessionState)
        if (!started) return false
        const [firstTurn] = await tx
          .insert(interviewTurns)
          .values({ ...turn, sessionId: session.id, askedAt: sql`now()` })
          .returning()
        if (!firstTurn) throw new Error("Insert first interview turn returned no row")
        return { session: started, turn: firstTurn }
      })
    },

    saveAnswer(session: SessionVersion, turnId: string, answerText: string) {
      return database.transaction(async (tx) => {
        const advanced = await advance(tx, session, "answer")
        if (!advanced) return null
        const [saved] = await tx
          .update(interviewTurns)
          .set({
            answerText,
            status: "ANSWERED",
            answeredAt: sql`now()`,
            nextAction: advanced.status === "COMPLETING" ? "END" : null
          })
          .where(
            and(
              eq(interviewTurns.id, turnId),
              eq(interviewTurns.sessionId, session.id),
              eq(interviewTurns.status, "AWAITING_ANSWER")
            )
          )
          .returning()
        if (!saved) throw new Error("Update interview turn returned no row")
        return { session: advanced, turn: saved }
      })
    },

    saveNext(
      session: SessionVersion,
      turnId: string,
      quickEvaluation: Record<string, unknown> | null,
      next: NewTurn | null
    ) {
      return database.transaction(async (tx) => {
        const advanced = await advance(tx, session, next ? "next" : "last")
        if (!advanced) return null
        const pending = advanced.status === "IN_PROGRESS" ? next : null
        const [updatedTurn] = await tx
          .update(interviewTurns)
          .set({
            quickEvaluation,
            nextAction: !pending ? "END" : pending.kind === "FOLLOW_UP" ? "FOLLOW_UP" : "NEXT_TOPIC"
          })
          .where(and(eq(interviewTurns.id, turnId), eq(interviewTurns.sessionId, session.id)))
          .returning()
        if (!updatedTurn) throw new Error("Update interview turn returned no row")
        let nextTurn: typeof interviewTurns.$inferSelect | undefined
        if (pending)
          [nextTurn] = await tx
            .insert(interviewTurns)
            .values({ ...pending, sessionId: session.id, askedAt: sql`now()` })
            .returning()
        if (pending && !nextTurn) throw new Error("Insert next interview turn returned no row")
        return { session: advanced, turn: updatedTurn, nextTurn }
      })
    },

    end(session: Pick<SessionRow, "id" | "userId">) {
      return database.transaction(async (tx) => {
        const [ended] = await tx
          .update(interviewSessions)
          .set({
            status: "COMPLETING",
            version: sql`${interviewSessions.version} + 1`,
            endReason: sql`case when ${expired} then 'TIME_LIMIT'::session_end_reason else 'USER_STOPPED'::session_end_reason end`,
            endedAt: sql`least(${deadline},statement_timestamp())`
          })
          .where(
            and(
              eq(interviewSessions.id, session.id),
              eq(interviewSessions.userId, session.userId),
              eq(interviewSessions.status, "IN_PROGRESS")
            )
          )
          .returning({ id: interviewSessions.id })
        if (ended) await interruptPending(tx, [session.id])
      })
    }
  }
}

export type InterviewRepository = ReturnType<typeof createInterviewRepository>
export type StoredSession = NonNullable<Awaited<ReturnType<InterviewRepository["find"]>>>
