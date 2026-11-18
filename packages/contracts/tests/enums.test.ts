import { Value } from "typebox/value"
import { describe, expect, it } from "vitest"

import {
  HealthzResponseSchema,
  LanguageSchema,
  SESSION_STATUSES,
  SessionStatusSchema
} from "../src"

describe("enum schema", () => {
  it("chấp nhận mọi trạng thái phiên đã khai báo", () => {
    for (const status of SESSION_STATUSES) {
      expect(Value.Check(SessionStatusSchema, status)).toBe(true)
    }
  })

  it("từ chối giá trị ngoài danh sách", () => {
    expect(Value.Check(SessionStatusSchema, "PAUSED")).toBe(false)
    expect(Value.Check(LanguageSchema, "fr")).toBe(false)
  })
})

describe("HealthzResponseSchema", () => {
  const meta = { correlationId: "req-1" }

  it("chấp nhận trạng thái ok và degraded", () => {
    const ok = { data: { status: "ok", database: "up" }, error: null, meta }
    const degraded = { data: { status: "degraded", database: "down" }, error: null, meta }
    expect(Value.Check(HealthzResponseSchema, ok)).toBe(true)
    expect(Value.Check(HealthzResponseSchema, degraded)).toBe(true)
  })

  it("từ chối trạng thái lạ", () => {
    const bad = { data: { status: "fine", database: "up" }, error: null, meta }
    expect(Value.Check(HealthzResponseSchema, bad)).toBe(false)
  })
})
