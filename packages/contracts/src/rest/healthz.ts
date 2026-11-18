import { Type, type Static } from "typebox"

import { successEnvelope } from "../common/envelope"

export const HealthzDataSchema = Type.Object({
  status: Type.Union([Type.Literal("ok"), Type.Literal("degraded")]),
  database: Type.Union([Type.Literal("up"), Type.Literal("down")])
})

export const HealthzResponseSchema = successEnvelope(HealthzDataSchema)
export type HealthzResponse = Static<typeof HealthzResponseSchema>
