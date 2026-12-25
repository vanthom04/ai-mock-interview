import { enumSchema } from "../common/enum-schema"
import { Type, type Static } from "typebox"

export const InterviewTopicSchema = Type.Object({
  id: Type.String({ minLength: 1, maxLength: 64 }),
  phase: enumSchema(["WARM_UP", "TECHNICAL_CORE", "DEEP_DIVE", "BEHAVIORAL", "CLOSING"] as const),
  title: Type.String({ minLength: 1, maxLength: 200 }),
  objective: Type.String({ minLength: 1, maxLength: 500 }),
  openingQuestion: Type.String({ minLength: 1, maxLength: 1000 })
})
export type InterviewTopic = Static<typeof InterviewTopicSchema>
export const InterviewPlanSchema = Type.Object({
  schemaVersion: Type.Literal(1),
  topics: Type.Array(InterviewTopicSchema, { minItems: 4, maxItems: 12 })
})
export type InterviewPlan = Static<typeof InterviewPlanSchema>
