import { Type, type Static } from "typebox"

import { successEnvelope } from "../common/envelope"
import { JdSummarySchema } from "../ai/jd-summary"

// POST /job-descriptions
export const CreateJobDescriptionBodySchema = Type.Object({
  title: Type.Optional(Type.String({ maxLength: 120 })),
  rawText: Type.String({ minLength: 1, maxLength: 20_000, pattern: "\\S" })
})
export type CreateJobDescriptionBody = Static<typeof CreateJobDescriptionBodySchema>

export const JobDescriptionSchema = Type.Object({
  id: Type.String({ format: "uuid" }),
  title: Type.Union([Type.String(), Type.Null()]),
  summary: JdSummarySchema,
  createdAt: Type.String({ format: "date-time" })
})
export type JobDescription = Static<typeof JobDescriptionSchema>

export const JobDescriptionResponseSchema = successEnvelope(JobDescriptionSchema)
