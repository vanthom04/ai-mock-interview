import Fastify, { type FastifyInstance } from "fastify"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { authPlugin } from "@/plugins/auth"
import { bearer } from "../../helpers/app"
import { signTestToken, testKeyResolver } from "../../helpers/jwt"

describe("authPlugin", () => {
  let app: FastifyInstance

  beforeAll(async () => {
    app = Fastify({ logger: false })
    await app.register(authPlugin, { keyResolver: testKeyResolver })

    app.get("/protected", { preHandler: [app.authenticate] }, async (req) => {
      return { user: req.user }
    })

    await app.ready()
  })

  afterAll(async () => {
    await app.close()
  })

  it("từ chối khi thiếu header Authorization (401)", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/protected"
    })

    expect(res.statusCode).toBe(401)
    const body = res.json<{ message: string }>()
    expect(body.message).toBe("Missing bearer token")
  })

  it("từ chối khi header không có tiền tố Bearer (401)", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/protected",
      headers: { authorization: "Basic 123456" }
    })

    expect(res.statusCode).toBe(401)
    const body = res.json<{ message: string }>()
    expect(body.message).toBe("Missing bearer token")
  })

  it("từ chối khi token không hợp lệ (401)", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/protected",
      headers: bearer("invalid-token-string")
    })

    expect(res.statusCode).toBe(401)
    const body = res.json<{ message: string }>()
    expect(body.message).toBe("Invalid token")
  })

  it("từ chối khi token đã hết hạn (401)", async () => {
    const expiredToken = await signTestToken({ exp: "-1s" })
    const res = await app.inject({
      method: "GET",
      url: "/protected",
      headers: bearer(expiredToken)
    })

    expect(res.statusCode).toBe(401)
    const body = res.json<{ message: string }>()
    expect(body.message).toBe("Token has expired")
  })

  it("từ chối khi token thiếu sub claim (401)", async () => {
    const invalidSubToken = await signTestToken({ sub: "" })
    const res = await app.inject({
      method: "GET",
      url: "/protected",
      headers: bearer(invalidSubToken)
    })

    expect(res.statusCode).toBe(401)
    const body = res.json<{ message: string }>()
    expect(body.message).toBe("Invalid token")
  })

  it("xác thực thành công và gắn request.user khi token hợp lệ (200)", async () => {
    const token = await signTestToken({
      sub: "user-123",
      email: "test@example.com",
      name: "Test User"
    })

    const res = await app.inject({
      method: "GET",
      url: "/protected",
      headers: bearer(token)
    })

    expect(res.statusCode).toBe(200)
    const body = res.json<{
      user: { id: string; email: string; name: string; emailVerified: boolean }
    }>()
    expect(body.user).toEqual({
      id: "user-123",
      email: "test@example.com",
      name: "Test User",
      emailVerified: true
    })
  })
})
