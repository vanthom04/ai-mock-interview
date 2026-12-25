import type { FastifyPluginAsyncTypebox } from "@fastify/type-provider-typebox"
import { CV_MAX_FILE_SIZE_BYTES, CvParamsSchema, CvResponseSchema } from "@mock-interview/contracts"

import multipart from "@fastify/multipart"

import { db } from "@/db/client"
import { storage } from "@/lib/storage"
import { createJobQueue } from "@/jobs/job-queue"
import { ValidationError } from "@/common/errors"
import { successBody } from "@/common/response"
import { createUsageRecorder } from "@/ai/usage-recorder"
import { createLlm } from "@/ai/create-llm"
import { createUserProfileRepository } from "@/modules/auth/user-profile-repository"
import { parseCv } from "./cv-parse-job"
import { createCvService } from "./cv-service"
import { createCvRepository } from "./cv-repository"

/** Đăng ký trong nhóm route đã có `authenticate`. */
export const cvRoutes: FastifyPluginAsyncTypebox = async (app) => {
  await app.register(multipart, {
    limits: { fileSize: CV_MAX_FILE_SIZE_BYTES, files: 1, fields: 0, parts: 1 }
  })

  const repository = createCvRepository(db)
  const llm = createLlm()
  const usageFor = createUsageRecorder(db, app.log)
  // Logger đã che dữ liệu của lỗi database
  const enqueue = createJobQueue((error) => {
    app.log.error({ err: error }, "CV job failed")
  })

  const service = createCvService({
    repository,
    profileRepository: createUserProfileRepository(db),
    storage,
    enqueueParse: (input) => {
      enqueue(() => parseCv({ repository, llm, usageFor }, input))
    },
    logError: (message, details) => {
      app.log.error(details, message)
    }
  })

  const security = [{ bearerAuth: [] }]

  app.post(
    "/cvs",
    {
      schema: {
        tags: ["CVs"],
        summary: "Upload CV (PDF/DOCX ≤ 5 MB), phân tích chạy nền",
        security,
        consumes: ["multipart/form-data"],
        // Chỉ để Swagger hiện ô chọn file; multipart không nằm trong request.body
        body: {
          type: "object",
          required: ["file"],
          properties: { file: { type: "string", format: "binary" } }
        },
        response: { 201: CvResponseSchema }
      },
      validatorCompiler: () => () => true
    },
    async (request, reply) => {
      const file = await request.file()
      if (file === undefined) {
        throw new ValidationError([{ instancePath: "/file", message: "is required" }])
      }

      const cv = await service.upload(request.user.id, file.filename, await file.toBuffer())
      return reply.code(201).send(successBody(request, cv))
    }
  )

  app.get(
    "/cvs/:cvId",
    {
      schema: {
        tags: ["CVs"],
        summary: "Trạng thái phân tích và hồ sơ trích từ CV",
        security,
        params: CvParamsSchema,
        response: { 200: CvResponseSchema }
      }
    },
    async (request) => successBody(request, await service.get(request.user.id, request.params.cvId))
  )

  app.delete(
    "/cvs/:cvId",
    { schema: { tags: ["CVs"], summary: "Xóa CV", security, params: CvParamsSchema } },
    async (request, reply) => {
      await service.remove(request.user.id, request.params.cvId)
      return reply.code(204).send()
    }
  )
}
