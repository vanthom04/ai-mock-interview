import type { Static } from "typebox"
import { Value } from "typebox/value"
import { describe, expect, expectTypeOf, it } from "vitest"

import { ERROR_CODES, ErrorCodeSchema, type ErrorCode } from "../src"

describe("ErrorCodeSchema", () => {
  it("giữ kiểu literal, chấp nhận mọi mã lỗi đã khai báo, từ chối mã lạ", () => {
    // Kiểm tra lúc typecheck: Static không bị nới thành string
    expectTypeOf<Static<typeof ErrorCodeSchema>>().toEqualTypeOf<ErrorCode>()

    for (const code of Object.values(ERROR_CODES)) {
      expect(Value.Check(ErrorCodeSchema, code)).toBe(true)
    }
    expect(Value.Check(ErrorCodeSchema, "SOMETHING_ELSE")).toBe(false)
  })
})
