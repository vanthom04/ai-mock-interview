import { Type, type Static } from "typebox"
import { enumSchema } from "../common/enum-schema"

export const CRITERION_KEYS = [
  "TECHNICAL_KNOWLEDGE",
  "PROBLEM_SOLVING",
  "CV_JD_RELEVANCE",
  "ANSWER_STRUCTURE",
  "COMMUNICATION"
] as const
export type CriterionKey = (typeof CRITERION_KEYS)[number]
export const RUBRIC_V1 = {
  TECHNICAL_KNOWLEDGE: 35,
  PROBLEM_SOLVING: 25,
  CV_JD_RELEVANCE: 15,
  ANSWER_STRUCTURE: 15,
  COMMUNICATION: 10
} as const satisfies Record<CriterionKey, number>
const text = Type.String({ minLength: 1 })
const evidence = Type.Array(Type.Object({ turnId: text, quote: text }))
const remarks = Type.Array(Type.Object({ text, evidence }))
export const ReportDraftSchema = Type.Object({
  criteria: Type.Array(
    Type.Object({
      key: enumSchema(CRITERION_KEYS),
      score: Type.Union([Type.Number({ minimum: 0, maximum: 10 }), Type.Null()]),
      reason: text,
      evidence
    }),
    { minItems: 4, maxItems: 5 }
  ),
  strengths: remarks,
  improvements: remarks,
  actionPlan: Type.Array(Type.Object({ title: text, detail: text })),
  summary: text
})
export type ReportDraft = Static<typeof ReportDraftSchema>
