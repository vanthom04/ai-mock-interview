import { Type, type Static } from "typebox"

import { enumSchema } from "../common/enum-schema"
import { successEnvelope } from "../common/envelope"
import {
  InterviewLevelSchema,
  InterviewRoleSchema,
  InterviewTypeSchema,
  LanguageSchema,
  SESSION_DURATIONS_MINUTES,
  type SessionDurationMinutes
} from "../enums"

const DurationSchema = Type.Unsafe<SessionDurationMinutes>(
  Type.Enum([...SESSION_DURATIONS_MINUTES])
)

// POST /interviews: CV bắt buộc, JD tùy chọn
export const CreateInterviewBodySchema = Type.Object({
  cvId: Type.String({ format: "uuid" }),
  jdId: Type.Optional(Type.String({ format: "uuid" })),
  role: InterviewRoleSchema,
  level: InterviewLevelSchema,
  interviewType: InterviewTypeSchema,
  durationMinutes: DurationSchema,
  language: LanguageSchema,
  storeAudio: Type.Optional(Type.Boolean({ default: false }))
})
export type CreateInterviewBody = Static<typeof CreateInterviewBodySchema>

export const InterviewSchema = Type.Object({
  id: Type.String({ format: "uuid" }),
  // Phiên vừa tạo chỉ ở DRAFT hoặc READY
  status: enumSchema(["DRAFT", "READY"]),
  version: Type.Integer({ minimum: 1 }),
  cvId: Type.String({ format: "uuid" }),
  jdId: Type.Union([Type.String({ format: "uuid" }), Type.Null()]),
  role: InterviewRoleSchema,
  level: InterviewLevelSchema,
  interviewType: InterviewTypeSchema,
  durationMinutes: DurationSchema,
  language: LanguageSchema,
  storeAudio: Type.Boolean(),
  createdAt: Type.String({ format: "date-time" })
})
export type Interview = Static<typeof InterviewSchema>

export const InterviewResponseSchema = successEnvelope(InterviewSchema)
