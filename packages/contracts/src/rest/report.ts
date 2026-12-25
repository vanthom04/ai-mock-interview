import { Type, type Static } from "typebox"
import { ReportDraftSchema } from "../ai/report"
import { successEnvelope } from "../common/envelope"

export const EvaluationReportSchema = Type.Object({
  ...ReportDraftSchema.properties,
  rubricVersion: Type.Literal("v1"),
  overallScore: Type.Number({ minimum: 0, maximum: 10 }),
  coverage: Type.Number({ minimum: 0, maximum: 1 }),
  confidence: Type.Number({ minimum: 0, maximum: 1 })
})
export type EvaluationReport = Static<typeof EvaluationReportSchema>
export const ReportStateSchema = Type.Union([
  Type.Object({ status: Type.Literal("PENDING") }),
  Type.Object({ status: Type.Literal("READY"), report: EvaluationReportSchema }),
  Type.Object({
    status: Type.Literal("FAILED"),
    failureCode: Type.String(),
    canRetry: Type.Boolean()
  })
])
export type ReportState = Static<typeof ReportStateSchema>
export const ReportResponseSchema = successEnvelope(ReportStateSchema)
