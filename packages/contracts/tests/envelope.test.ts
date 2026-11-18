import { Type } from "typebox"
import { Value } from "typebox/value"
import { describe, expect, it } from "vitest"

import { ERROR_CODES, ErrorEnvelopeSchema, MetaSchema, successEnvelope } from "../src"

describe("successEnvelope", () => {
  const schema = successEnvelope(Type.Object({ id: Type.String() }))
  const meta = { correlationId: "req-1" }

  it("chấp nhận envelope thành công hợp lệ", () => {
    expect(Value.Check(schema, { data: { id: "a" }, error: null, meta })).toBe(true)
  })

  it("từ chối khi error không phải null", () => {
    const body = { data: { id: "a" }, error: { code: "NOT_FOUND", message: "x" }, meta }
    expect(Value.Check(schema, body)).toBe(false)
  })

  it("từ chối khi thiếu correlationId", () => {
    expect(Value.Check(schema, { data: { id: "a" }, error: null, meta: {} })).toBe(false)
  })

  it("chấp nhận meta phân trang", () => {
    const paged = { correlationId: "r", total: 10, page: 1, limit: 5, totalPages: 2 }
    expect(Value.Check(MetaSchema, paged)).toBe(true)
  })
})

describe("ErrorEnvelopeSchema", () => {
  const meta = { correlationId: "req-1" }

  it("chấp nhận mọi mã lỗi đã khai báo", () => {
    for (const code of Object.values(ERROR_CODES)) {
      const body = { data: null, error: { code, message: "x" }, meta }
      expect(Value.Check(ErrorEnvelopeSchema, body)).toBe(true)
    }
  })

  it("từ chối mã lỗi lạ", () => {
    const body = { data: null, error: { code: "UNKNOWN", message: "x" }, meta }
    expect(Value.Check(ErrorEnvelopeSchema, body)).toBe(false)
  })
})
