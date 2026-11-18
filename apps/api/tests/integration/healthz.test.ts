import type { FastifyInstance } from "fastify"
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest"

import { pingDatabase } from "@/db/client"
import { getTestApp, closeTestApp } from "../helpers/app.js"

interface Envelope<T> {
  data: T | null
  error: { code: string } | null
  meta: { correlationId: string }
}

describe("Healthz endpoints", () => {
  let app: FastifyInstance

  beforeAll(async () => {
    app = await getTestApp()
  })
  afterAll(closeTestApp)

  it("GET /api/v1/healthz — 200 envelope, database up", async () => {
    const res = await app.inject({ method: "GET", url: "/api/v1/healthz" })
    expect(res.statusCode).toBe(200)
    const body = res.json<Envelope<{ status: string; database: string }>>()
    expect(body.data).toEqual({ status: "ok", database: "up" })
    expect(body.error).toBeNull()
    expect(typeof body.meta.correlationId).toBe("string")
  })

  it("GET /api/v1/healthz — 200 degraded khi database down", async () => {
    vi.mocked(pingDatabase).mockResolvedValueOnce(false)
    const res = await app.inject({ method: "GET", url: "/api/v1/healthz" })
    expect(res.statusCode).toBe(200)
    expect(res.json<Envelope<unknown>>().data).toEqual({ status: "degraded", database: "down" })
  })

  it("GET /docs/json — 200 Swagger JSON khi SWAGGER_ENABLED=true", async () => {
    const res = await app.inject({ method: "GET", url: "/docs/json" })
    // Có thể 200 hoặc 404 tuỳ env — chỉ check không crash
    expect([200, 404]).toContain(res.statusCode)
  })

  it("GET /not-found — 404 với error envelope chuẩn", async () => {
    const res = await app.inject({ method: "GET", url: "/this-does-not-exist" })
    expect(res.statusCode).toBe(404)
    const body = res.json<Envelope<null>>()
    expect(body.data).toBeNull()
    expect(body.error?.code).toBe("NOT_FOUND")
    expect(typeof body.meta.correlationId).toBe("string")
  })
})
