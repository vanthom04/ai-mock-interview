import { EvaluationReportSchema, type ReportState } from "@mock-interview/contracts"
import { Value } from "typebox/value"
import type { LlmPort } from "@/ai/ports/llm-port"
import type { UsageRecorder } from "@/ai/usage-recorder"
import { NotFoundError, SessionInvalidStateError } from "@/common/errors"
import { createJobQueue } from "@/jobs/job-queue"
import type { ReportJob, ReportRepository } from "./report-repository"
import { rubricFor, scoreReport } from "./rubric"

interface Dependencies {
  repository: ReportRepository
  llm: Pick<LlmPort, "evaluateInterview">
  usageFor: UsageRecorder
  logError: (message: string) => void
}

export const createReportService = ({ repository, llm, usageFor, logError }: Dependencies) => {
  const queue = createJobQueue(() => {
    logError("Không cập nhật được trạng thái báo cáo")
  })
  const scheduled = new Set<string>()
  const run = async (job: ReportJob) => {
    const input = await repository.load(job)
    if (!input) return
    const { userId, snapshot, ...config } = input
    if (config.transcript.length < 2) return repository.fail(job, "INSUFFICIENT_EVIDENCE")
    try {
      const context = {
        ...config,
        snapshot: snapshot ?? {},
        rubric: rubricFor(config.interviewType)
      }
      const result = await llm.evaluateInterview(context, usageFor(userId, "FINAL_REPORT", job.id))
      const report = scoreReport(result.data, context)
      if (report) await repository.complete(job, report, result)
      else await repository.fail(job, "INSUFFICIENT_EVIDENCE")
    } catch {
      logError("Chấm báo cáo thất bại")
      await repository.fail(job, "REPORT_GENERATION_FAILED")
    }
  }
  const enqueue = ({ id, version }: ReportJob) => {
    const key = `${id}:${version}`
    if (scheduled.has(key)) return
    scheduled.add(key)
    queue(async () => {
      try {
        await run({ id, version })
      } finally {
        scheduled.delete(key)
      }
    })
  }
  const owned = async (userId: string, id: string) => {
    const session = await repository.findOwned(id, userId)
    if (!session) throw new NotFoundError("Interview")
    return session
  }
  return {
    enqueue,
    async recover() {
      const jobs = await repository.pending()
      jobs.forEach(enqueue)
    },
    async get(userId: string, id: string): Promise<ReportState> {
      const session = await owned(userId, id)
      if (session.status === "COMPLETING") {
        enqueue(session)
        return { status: "PENDING" }
      }
      if (session.status === "FAILED") {
        const failureCode = session.failureCode ?? "UNKNOWN"
        return {
          status: "FAILED",
          failureCode,
          canRetry: failureCode === "REPORT_GENERATION_FAILED"
        }
      }
      if (session.status === "COMPLETED" && Value.Check(EvaluationReportSchema, session.report))
        return { status: "READY", report: session.report }
      throw new SessionInvalidStateError()
    },
    async retry(userId: string, id: string): Promise<ReportState> {
      const session = await owned(userId, id)
      const job = await repository.retry(session, userId)
      if (!job) throw new SessionInvalidStateError()
      enqueue(job)
      return { status: "PENDING" }
    }
  }
}
