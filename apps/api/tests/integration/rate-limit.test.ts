import { afterAll, describe, expect, it, vi } from "vitest"

// stubEnv phải chạy TRƯỚC khi env.ts được import -> chỉ import helpers/app bằng dynamic import
vi.stubEnv("RATE_LIMIT_MAX", "3")
vi.stubEnv("RATE_LIMIT_WINDOW", "1 minute")
vi.stubEnv("TRUSTED_PROXY_CIDRS", "")
const { getTestApp, closeTestApp } = await import("../helpers/app.js")

interface ErrorBody {
  data: null
  error: {
    code: string
    message: string
  }
  meta: { correlationId: string }
}

// Store in-memory của @fastify/rate-limit (không Redis).
// Không cần DB: request bị chặn ở bước xác thực.
describe("Rate limit", () => {
  afterAll(closeTestApp)

  it("đếm cả request thiếu token (limiter chạy trước authenticate) rồi trả 429 đúng định dạng", async () => {
    const app = await getTestApp()
    const responses = []
    for (let i = 0; i < 5; i++) {
      responses.push(await app.inject({ method: "GET", url: "/api/v1/users/me" }))
    }

    expect(responses.map((r) => r.statusCode)).toEqual([401, 401, 401, 429, 429])
    expect(responses.slice(0, 3).map((r) => r.headers["x-ratelimit-remaining"])).toEqual([
      "2",
      "1",
      "0"
    ])

    const blocked = responses.find((r) => r.statusCode === 429)
    expect(blocked?.headers["retry-after"]).toBeDefined()
    const body = blocked?.json<ErrorBody>()

    if (body === undefined) {
      throw new Error("Expected a 429 response")
    }

    expect(body.data).toBeNull()
    expect(body.error.code).toBe("TOO_MANY_REQUESTS")
    expect(body.error.message).toMatch(/Retry after \d+s/)
    expect(typeof body.meta.correlationId).toBe("string")
  })

  it("/healthz có hạn mức riêng nên không bị chặn bởi giới hạn của API", async () => {
    const app = await getTestApp()
    for (let i = 0; i < 8; i++) {
      expect((await app.inject({ method: "GET", url: "/api/v1/healthz" })).statusCode).toBe(200)
    }
  })
})

describe("IP dùng cho rate limit", () => {
  it.each([
    { trustedProxies: "", source: "192.0.2.10", expectedIp: "192.0.2.10" },
    { trustedProxies: " 192.0.2.0/24, , ::1 ", source: "192.0.2.10", expectedIp: "198.51.100.10" },
    { trustedProxies: "192.0.2.0/24", source: "203.0.113.10", expectedIp: "203.0.113.10" }
  ])(
    "lấy IP $expectedIp khi kết nối từ $source",
    async ({ trustedProxies, source, expectedIp }) => {
      vi.stubEnv("TRUSTED_PROXY_CIDRS", trustedProxies)
      vi.resetModules()
      const { buildApp } = await import("@/app")
      const app = await buildApp()

      try {
        app.get("/test-client-ip", (request) => ({ ip: request.ip }))
        const response = await app.inject({
          url: "/test-client-ip",
          remoteAddress: source,
          headers: { "x-forwarded-for": "198.51.100.10" }
        })

        expect(response.json()).toEqual({ ip: expectedIp })
      } finally {
        await app.close()
        vi.stubEnv("TRUSTED_PROXY_CIDRS", "")
      }
    }
  )
})
