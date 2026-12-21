import { Type, type Static } from "typebox"

import { InterviewRoleSchema } from "../enums"
import { successEnvelope } from "../common/envelope"

// PUT /users/me/profile
export const UpsertProfileBodySchema = Type.Object({
  // pattern: không nhận chuỗi toàn khoảng trắng (khớp CHECK trong DB)
  fullName: Type.String({ minLength: 1, maxLength: 100, pattern: "\\S" }),
  targetRole: InterviewRoleSchema,
  experienceYears: Type.Integer({ minimum: 0, maximum: 50 })
})
export type UpsertProfileBody = Static<typeof UpsertProfileBodySchema>

export const UserProfileSchema = Type.Object({
  ...UpsertProfileBodySchema.properties,
  createdAt: Type.String({ format: "date-time" }),
  updatedAt: Type.String({ format: "date-time" })
})
export type UserProfile = Static<typeof UserProfileSchema>

export const UserProfileResponseSchema = successEnvelope(UserProfileSchema)
