import { Type, type Static } from "typebox"

import { enumSchema } from "../common/enum-schema"
import { successEnvelope } from "../common/envelope"
import {
  InterviewLevelSchema,
  InterviewRoleSchema,
  InterviewTypeSchema,
  LanguageSchema,
  SessionEndReasonSchema,
  SessionStatusSchema,
  TurnKindSchema,
  TurnStatusSchema,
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

export const ANSWER_MAX_LENGTH = 5000

export const InterviewParamsSchema = Type.Object({ id: Type.String({ format: "uuid" }) })
export const TurnParamsSchema = Type.Object({
  id: Type.String({ format: "uuid" }),
  turnId: Type.String({ format: "uuid" })
})
export const AnswerTurnBodySchema = Type.Object({
  answerText: Type.String({ minLength: 1, maxLength: ANSWER_MAX_LENGTH })
})

const DateTime = Type.String({ format: "date-time" })
const NullableDateTime = Type.Union([DateTime, Type.Null()])

export const InterviewTurnSchema = Type.Object({
  id: Type.String({ format: "uuid" }),
  sequenceNo: Type.Integer({ minimum: 1 }),
  mainQuestionNo: Type.Integer({ minimum: 1 }),
  kind: TurnKindSchema,
  questionText: Type.String(),
  status: TurnStatusSchema,
  answerText: Type.Union([Type.String(), Type.Null()]),
  askedAt: DateTime,
  answeredAt: NullableDateTime
})
export type InterviewTurn = Static<typeof InterviewTurnSchema>

// Câu đang chờ trả lời là lượt có status AWAITING_ANSWER
export const InterviewStateSchema = Type.Object({
  id: Type.String({ format: "uuid" }),
  status: SessionStatusSchema,
  role: InterviewRoleSchema,
  level: InterviewLevelSchema,
  interviewType: InterviewTypeSchema,
  language: LanguageSchema,
  durationMinutes: DurationSchema,
  maxQuestions: Type.Integer({ minimum: 1 }),
  startedAt: NullableDateTime,
  endsAt: NullableDateTime,
  endedAt: NullableDateTime,
  endReason: Type.Union([SessionEndReasonSchema, Type.Null()]),
  turns: Type.Array(InterviewTurnSchema)
})
export type InterviewState = Static<typeof InterviewStateSchema>

export const InterviewStateResponseSchema = successEnvelope(InterviewStateSchema)
