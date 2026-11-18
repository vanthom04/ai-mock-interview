import type { FastifyInstance } from "fastify"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { buildApp } from "@/app"
import { testKeyResolver } from "../helpers/jwt"

interface ErrorEnvelope {
  data: null
  error: { code: string; message: string }
  meta: { correlationId: string }
}

describe("Error handler — lỗi 4xx của Fastify", () => {
  let app: FastifyInstance

  beforeAll(async () => {
    app = await buildApp({ authKeyResolver: testKeyResolver })
    // Route tạm nhận body để kích hoạt bộ parse của Fastify
    app.post("/probe", async () => ({ ok: true }))
    await app.ready()
  })
  afterAll(() => app.close())

  it("JSON hỏng — 400 BAD_REQUEST thay vì 500", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/probe",
      headers: { "content-type": "application/json" },
      payload: "{bad"
    })
    expect(res.statusCode).toBe(400)
    expect(res.json<ErrorEnvelope>().error.code).toBe("BAD_REQUEST")
  })

  it("content-type không hỗ trợ — 415 BAD_REQUEST", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/probe",
      headers: { "content-type": "application/xml" },
      payload: "<a/>"
    })
    expect(res.statusCode).toBe(415)
    expect(res.json<ErrorEnvelope>().error.code).toBe("BAD_REQUEST")
  })

  it("Swagger khai báo OpenAPI 3.x", async () => {
    const res = await app.inject({ method: "GET", url: "/docs/json" })
    expect(res.json<{ openapi: string }>().openapi).toMatch(/^3\./)
  })
})
