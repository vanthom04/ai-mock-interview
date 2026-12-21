import type { FastifyPluginCallbackTypebox } from "@fastify/type-provider-typebox"
import { UpsertProfileBodySchema, UserProfileResponseSchema } from "@mock-interview/contracts"

import { db } from "@/db/client"
import { successBody } from "@/common/response"
import { createUserProfileService } from "./user-profile-service"
import { createUserProfileRepository } from "./user-profile-repository"

/** Đăng ký trong nhóm route đã có `authenticate`. */
export const userRoutes: FastifyPluginCallbackTypebox = (app, _options, done) => {
  const service = createUserProfileService(createUserProfileRepository(db))

  app.get(
    "/users/me",
    {
      schema: {
        tags: ["Users"],
        summary: "Lấy thông tin tài khoản hiện tại",
        security: [{ bearerAuth: [] }]
      }
    },
    async (request) => successBody(request, request.user)
  )

  app.get(
    "/users/me/profile",
    {
      schema: {
        tags: ["Users"],
        summary: "Lấy hồ sơ của tài khoản hiện tại (404 nếu chưa tạo)",
        security: [{ bearerAuth: [] }],
        response: { 200: UserProfileResponseSchema }
      }
    },
    async (request) => successBody(request, await service.get(request.user.id))
  )

  app.put(
    "/users/me/profile",
    {
      schema: {
        tags: ["Users"],
        summary: "Tạo hoặc cập nhật hồ sơ của tài khoản hiện tại",
        security: [{ bearerAuth: [] }],
        body: UpsertProfileBodySchema,
        response: { 200: UserProfileResponseSchema }
      }
    },
    async (request) => successBody(request, await service.upsert(request.user.id, request.body))
  )

  done()
}
