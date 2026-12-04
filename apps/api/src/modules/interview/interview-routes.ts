import type { FastifyPluginCallbackTypebox } from "@fastify/type-provider-typebox"
import { CreateInterviewBodySchema, InterviewResponseSchema } from "@mock-interview/contracts"

import { db } from "@/db/client"
import { successBody } from "@/common/response"
import { createCvRepository } from "@/modules/cv/cv-repository"
import { createUserProfileRepository } from "@/modules/auth/user-profile-repository"
import { createJobDescriptionRepository } from "@/modules/job-description/job-description-repository"
import { createInterviewService } from "./interview-service"
import { createInterviewRepository } from "./interview-repository"

/** Đăng ký trong nhóm route đã có `authenticate`. */
export const interviewRoutes: FastifyPluginCallbackTypebox = (app, _options, done) => {
  const service = createInterviewService({
    repository: createInterviewRepository(db),
    profileRepository: createUserProfileRepository(db),
    cvRepository: createCvRepository(db),
    jobDescriptionRepository: createJobDescriptionRepository(db)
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
    async (request, reply) =>
      reply
        .code(201)
        .send(successBody(request, await service.create(request.user.id, request.body)))
  )

  done()
}
