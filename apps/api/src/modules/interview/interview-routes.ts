import type { FastifyPluginCallbackTypebox } from "@fastify/type-provider-typebox"
import {
  AnswerTurnBodySchema,
  CreateInterviewBodySchema,
  InterviewParamsSchema,
  InterviewResponseSchema,
  ReportResponseSchema,
  InterviewStateResponseSchema,
  TurnParamsSchema
} from "@mock-interview/contracts"

import { createReportRepository } from "@/modules/evaluation/report-repository"
import { createReportService } from "@/modules/evaluation/report-service"
import { db } from "@/db/client"
import { createUsageRecorder } from "@/ai/usage-recorder"
import { createLlm } from "@/ai/create-llm"
import { ValidationError } from "@/common/errors"
import { successBody } from "@/common/response"
import { createCvRepository } from "@/modules/cv/cv-repository"
import { createUserProfileRepository } from "@/modules/auth/user-profile-repository"
import { createJobDescriptionRepository } from "@/modules/job-description/job-description-repository"
import { createInterviewService } from "./interview-service"
import { createInterviewRepository } from "./interview-repository"
import { createInterviewSessionService } from "./interview-session-service"

/** Đăng ký trong nhóm route đã có `authenticate`. */
export const interviewRoutes: FastifyPluginCallbackTypebox = (app, _options, done) => {
  const dependencies = {
    repository: createInterviewRepository(db),
    profileRepository: createUserProfileRepository(db),
    cvRepository: createCvRepository(db),
    jobDescriptionRepository: createJobDescriptionRepository(db)
  }
  const service = createInterviewService(dependencies)
  const llm = createLlm()
  const usageFor = createUsageRecorder(db, app.log)
  const reports = createReportService({
    repository: createReportRepository(db),
    llm,
    usageFor,
    logError: (message) => {
      app.log.error(message)
    }
  })
  const recover = async () => {
    try {
      await dependencies.repository.closeExpired()
      await reports.recover()
    } catch {
      app.log.error("Không khôi phục được phiên phỏng vấn")
    }
  }
  let timer: NodeJS.Timeout | undefined
  app.addHook("onListen", async () => {
    timer = setInterval(() => void recover(), 60_000).unref()
    await recover()
  })
  app.addHook("onClose", async () => {
    clearInterval(timer)
  })
  const sessions = createInterviewSessionService({
    ...dependencies,
    llm,
    usageFor,
    enqueueReport: reports.enqueue,
    logError: (message, details) => {
      app.log.error(details, message)
    }
  })
  const routeSchema = (summary: string) => ({
    tags: ["Interviews"],
    summary,
    security: [{ bearerAuth: [] }],
    response: { 200: InterviewStateResponseSchema }
  })

  app.post(
    "/interviews",
    {
      schema: {
        tags: ["Interviews"],
        summary: "Tạo phiên phỏng vấn (READY nếu CV đã phân tích xong, ngược lại DRAFT)",
        security: [{ bearerAuth: [] }],
        body: CreateInterviewBodySchema,
        response: { 201: InterviewResponseSchema }
      }
    },
    async (request, reply) => {
      const created = await service.create(request.user.id, request.body)
      if (created.status === "READY") void sessions.prewarm(request.user.id, created.id)
      return reply.code(201).send(successBody(request, created))
    }
  )

  app.get(
    "/interviews/:id",
    { schema: { ...routeSchema("Trạng thái phiên và các lượt"), params: InterviewParamsSchema } },
    async (request) => successBody(request, await sessions.get(request.user.id, request.params.id))
  )

  app.post(
    "/interviews/:id/start",
    { schema: { ...routeSchema("Bắt đầu phiên, tạo câu hỏi đầu"), params: InterviewParamsSchema } },
    async (request) =>
      successBody(request, await sessions.start(request.user.id, request.params.id))
  )

  app.post(
    "/interviews/:id/turns/:turnId/answer",
    {
      schema: {
        ...routeSchema("Gửi câu trả lời, nhận câu hỏi tiếp theo"),
        params: TurnParamsSchema,
        body: AnswerTurnBodySchema
      }
    },
    async (request) => {
      const { id, turnId } = request.params
      return successBody(
        request,
        await sessions.answer(request.user.id, id, turnId, request.body.answerText)
      )
    }
  )

  app.post(
    "/interviews/:id/next-question",
    { schema: { ...routeSchema("Khôi phục câu hỏi tiếp theo"), params: InterviewParamsSchema } },
    async (request) => {
      if (request.body !== undefined) throw new ValidationError([{ path: "/" }])
      return successBody(request, await sessions.nextQuestion(request.user.id, request.params.id))
    }
  )

  app.post(
    "/interviews/:id/finish",
    { schema: { ...routeSchema("Kết thúc phiên, vào COMPLETING"), params: InterviewParamsSchema } },
    async (request) =>
      successBody(request, await sessions.finish(request.user.id, request.params.id))
  )

  const reportSchema = { params: InterviewParamsSchema, response: { 200: ReportResponseSchema } }
  app.get(
    "/interviews/:id/report",
    { schema: { ...routeSchema("Xem trạng thái và báo cáo luyện tập"), ...reportSchema } },
    async (request) => successBody(request, await reports.get(request.user.id, request.params.id))
  )
  app.post(
    "/interviews/:id/report/retry",
    { schema: { ...routeSchema("Thử chấm lại báo cáo bị lỗi"), ...reportSchema } },
    async (request) => successBody(request, await reports.retry(request.user.id, request.params.id))
  )
  done()
}
