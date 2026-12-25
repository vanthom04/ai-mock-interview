import type { FastifyPluginCallbackTypebox } from "@fastify/type-provider-typebox"
import {
  CreateJobDescriptionBodySchema,
  JobDescriptionResponseSchema
} from "@mock-interview/contracts"

import { db } from "@/db/client"
import { successBody } from "@/common/response"
import { createUsageRecorder } from "@/ai/usage-recorder"
import { createLlm } from "@/ai/create-llm"
import { createUserProfileRepository } from "@/modules/auth/user-profile-repository"

import { createJobDescriptionService } from "./job-description-service"
import { createJobDescriptionRepository } from "./job-description-repository"

/** Đăng ký trong nhóm route đã có `authenticate`. */
export const jobDescriptionRoutes: FastifyPluginCallbackTypebox = (app, _options, done) => {
  const service = createJobDescriptionService({
    repository: createJobDescriptionRepository(db),
    profileRepository: createUserProfileRepository(db),
    usageFor: createUsageRecorder(db, app.log),
    llm: createLlm()
  })

  app.post(
    "/job-descriptions",
    {
      schema: {
        tags: ["Job descriptions"],
        summary: "Tạo JD và tóm tắt bằng AI (mẫu cố định nếu server chưa có khóa AI)",
        security: [{ bearerAuth: [] }],
        body: CreateJobDescriptionBodySchema,
        response: { 201: JobDescriptionResponseSchema }
      }
    },
    async (request, reply) => {
      return reply
        .code(201)
        .send(successBody(request, await service.create(request.user.id, request.body)))
    }
  )

  done()
}
