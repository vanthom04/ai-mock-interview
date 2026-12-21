import Fastify from "fastify"
import { Type } from "typebox"
import { describe, it, expect } from "vitest"
import { successEnvelope, type Meta } from "@mock-interview/contracts"

import { cursorPaginated, omitFields, paginated, pickFields } from "@/common/response"

describe("response phân trang", () => {
  it("giữ metadata phân trang khi Fastify serialize JSON", async () => {
    const app = Fastify({ genReqId: () => "test-request" })
    const options = { schema: { response: { 200: successEnvelope(Type.Array(Type.String())) } } }
    app.get("/page", options, (_request, reply) =>
      paginated(reply, ["a"], { total: 42, page: 1, limit: 10 })
    )
    app.get("/cursor", options, (_request, reply) => cursorPaginated(reply, ["a"], "next", 42))
    app.get("/last", options, (_request, reply) => cursorPaginated(reply, ["a"], null))

    try {
      const page = await app.inject("/page")
      expect(page.json<{ meta: Meta }>().meta).toEqual({
        correlationId: "test-request",
        total: 42,
        page: 1,
        limit: 10,
        totalPages: 5
      })

      const cursor = await app.inject("/cursor")
      expect(cursor.json<{ meta: Meta }>().meta).toEqual({
        correlationId: "test-request",
        total: 42,
        nextCursor: "next"
      })

      const last = await app.inject("/last")
      expect(last.json<{ meta: Meta }>().meta).toEqual({
        correlationId: "test-request",
        nextCursor: null
      })
    } finally {
      await app.close()
    }
  })
})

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
