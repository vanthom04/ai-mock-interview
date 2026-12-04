import type { Static } from "typebox"

import { Value } from "typebox/value"
import { describe, expect, it } from "vitest"

import { SessionStatusSchema, type SessionStatus } from "@mock-interview/contracts"

// Kiểm tra kiểu: Static của schema phải tương đương SessionStatus (lỗi biên dịch nếu lệch)
const toSessionStatus = (value: Static<typeof SessionStatusSchema>): SessionStatus => value

describe("enumSchema", () => {
  it("suy ra đúng kiểu literal union", () => {
    expect(toSessionStatus("DRAFT")).toBe("DRAFT")
  })

  it("chấp nhận giá trị hợp lệ và từ chối giá trị ngoài danh sách", () => {
    expect(Value.Check(SessionStatusSchema, "READY")).toBe(true)
    expect(Value.Check(SessionStatusSchema, "UNKNOWN")).toBe(false)
  })
})
