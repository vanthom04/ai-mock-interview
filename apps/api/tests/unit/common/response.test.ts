import { describe, it, expect } from "vitest"

import { omitFields, pickFields } from "@/common/response"

describe("omitFields()", () => {
  it("xoá các field được chỉ định", () => {
    const user = { id: "1", name: "Alice", email: "a@b.com", password: "secret" }
    const result = omitFields(user, ["password"])
    expect(result).not.toHaveProperty("password")
    expect(result.name).toBe("Alice")
    expect(result.email).toBe("a@b.com")
  })

  it("xoá nhiều fields cùng lúc", () => {
    const obj = { a: 1, b: 2, c: 3, d: 4 }
    const result = omitFields(obj, ["b", "d"])
    expect(result).toEqual({ a: 1, c: 3 })
  })

  it("không thay đổi object gốc", () => {
    const user = { id: "1", password: "secret" }
    omitFields(user, ["password"])
    expect(user.password).toBe("secret")
  })
})

describe("pickFields()", () => {
  it("chỉ giữ lại các field được chỉ định", () => {
    const user = { id: "1", name: "Alice", password: "secret", role: "admin" }
    const result = pickFields(user, ["id", "name"])
    expect(result).toEqual({ id: "1", name: "Alice" })
    expect(result).not.toHaveProperty("password")
  })
})
