import type { EvaluationReport } from "@mock-interview/contracts"
import { and, asc, eq } from "drizzle-orm"
import type { db } from "@/db/client"
import {
  evaluationReports as reports,
  interviewSessions as sessions,
  interviewTurns as turns
} from "@/db/schema"

export interface ReportJob {
  id: string
  version: number
}
const pending = ({ id, version }: ReportJob) =>
  and(eq(sessions.id, id), eq(sessions.version, version), eq(sessions.status, "COMPLETING"))
const jobColumns = { id: sessions.id, version: sessions.version }

export const createReportRepository = (database: typeof db) => ({
  pending: async () =>
    database.select(jobColumns).from(sessions).where(eq(sessions.status, "COMPLETING")),
  async load(job: ReportJob) {
    const [session] = await database
      .select({
        userId: sessions.userId,
        role: sessions.role,
        level: sessions.level,
        language: sessions.language,
        interviewType: sessions.interviewType,
        durationMinutes: sessions.durationMinutes,
        snapshot: sessions.contextSnapshot
      })
      .from(sessions)
      .where(pending(job))
    if (!session) return
    const rows = await database
      .select({ turnId: turns.id, question: turns.questionText, answer: turns.answerText })
      .from(turns)
      .where(and(eq(turns.sessionId, job.id), eq(turns.status, "ANSWERED")))
      .orderBy(asc(turns.sequenceNo))
    const transcript = rows.flatMap((row) =>
      row.answer?.trim() ? [{ ...row, answer: row.answer }] : []
    )
    return { ...session, transcript }
  },
  async findOwned(id: string, userId: string) {
    const [row] = await database
      .select({
        ...jobColumns,
        status: sessions.status,
        failureCode: sessions.failureCode,
        report: reports.report
      })
      .from(sessions)
      .leftJoin(reports, and(eq(reports.sessionId, sessions.id), eq(reports.isCurrent, true)))
      .where(and(eq(sessions.id, id), eq(sessions.userId, userId)))
    return row
  },
  async retry(job: ReportJob, userId: string) {
    const [updated] = await database
      .update(sessions)
      .set({ status: "COMPLETING", version: job.version + 1, failureCode: null })
      .where(
        and(
          eq(sessions.id, job.id),
          eq(sessions.userId, userId),
          eq(sessions.version, job.version),
          eq(sessions.status, "FAILED"),
          eq(sessions.failureCode, "REPORT_GENERATION_FAILED")
        )
      )
      .returning(jobColumns)
    return updated
  },
  async fail(job: ReportJob, failureCode: "INSUFFICIENT_EVIDENCE" | "REPORT_GENERATION_FAILED") {
    await database
      .update(sessions)
      .set({ status: "FAILED", failureCode, version: job.version + 1 })
      .where(pending(job))
  },
  async complete(
    job: ReportJob,
    report: EvaluationReport,
    metadata: { modelId: string; promptVersion: string }
  ) {
    await database.transaction(async (tx) => {
      const [claimed] = await tx
        .update(sessions)
        .set({ status: "COMPLETED", version: job.version + 1, failureCode: null })
        .where(pending(job))
        .returning({ id: sessions.id })
      if (!claimed) return
      await tx.insert(reports).values({
        sessionId: job.id,
        report,
        overallScore: report.overallScore,
        confidence: report.confidence,
        rubricVersion: report.rubricVersion,
        reportSchemaVersion: 1,
        modelId: metadata.modelId,
        promptVersion: metadata.promptVersion
      })
    })
  }
})
export type ReportRepository = ReturnType<typeof createReportRepository>
