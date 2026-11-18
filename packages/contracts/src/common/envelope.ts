import { Type, type Static, type TSchema } from "typebox"

import { ErrorCodeSchema } from "./error-codes"

// correlationId luôn có; các trường còn lại chỉ xuất hiện ở response phân trang
export const MetaSchema = Type.Object({
  correlationId: Type.String(),
  total: Type.Optional(Type.Integer()),
  page: Type.Optional(Type.Integer()),
  limit: Type.Optional(Type.Integer()),
  totalPages: Type.Optional(Type.Integer()),
  nextCursor: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  took: Type.Optional(Type.Number())
})
export type Meta = Static<typeof MetaSchema>

// Envelope thành công: { data, error: null, meta }
export const successEnvelope = <T extends TSchema>(data: T) => {
  return Type.Object({ data, error: Type.Null(), meta: MetaSchema })
}

// Envelope lỗi: { data: null, error: { code, message }, meta }
export const ErrorEnvelopeSchema = Type.Object({
  data: Type.Null(),
  error: Type.Object({
    code: ErrorCodeSchema,
    message: Type.String(),
    details: Type.Optional(Type.Unknown())
  }),
  meta: MetaSchema
})
export type ErrorEnvelope = Static<typeof ErrorEnvelopeSchema>
