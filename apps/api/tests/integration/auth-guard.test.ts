import type { FastifyInstance } from "fastify"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { bearer, closeTestApp, getTestApp } from "../helpers/app.js"

const METHODS = ["get", "post", "put", "patch", "delete"] as const
// `authenticate` chạy ở onRequest (trước validate) nên giá trị path param không quan trọng
const PLACEHOLDER = "00000000-0000-4000-8000-000000000000"

// Chốt chặn "secure by default": route nào nằm dưới /api/ mà quên bảo vệ sẽ làm test này fail.
// Danh sách route lấy động từ OpenAPI nên route mới tự được kiểm tra, không cần cập nhật test.
// Route công khai phải khai báo tường minh `security: []` (vd. /api/v1/healthz) mới được miễn.
describe("Mọi route /api/* đều yêu cầu đăng nhập", () => {
  let app: FastifyInstance
  let apiRoutes: { method: (typeof METHODS)[number]; url: string }[]

  beforeAll(async () => {
    app = await getTestApp()
    const paths = app.swagger().paths ?? {}
    apiRoutes = Object.entries(paths)
      .filter(([path]) => path.startsWith("/api/"))
      .flatMap(([path, item]) => {
        return METHODS.filter((method) => {
          const operation = item?.[method]
          return operation !== undefined && operation.security?.length !== 0
        }).map((method) => ({
          method,
          url: path.replace(/\{[^}]+\}/g, PLACEHOLDER)
        }))
      })
  })
  afterAll(closeTestApp)

  it("có route để kiểm tra (tránh test rỗng vô nghĩa)", () => {
    expect(apiRoutes.length).toBeGreaterThanOrEqual(1)
  })

  it("401 khi không có token", async () => {
    const failures: string[] = []
    for (const { method, url } of apiRoutes) {
      const res = await app.inject({ method: method.toUpperCase() as "GET", url })
      if (res.statusCode !== 401) {
        failures.push(`${method.toUpperCase()} ${url} -> ${res.statusCode}`)
      }
    }
    expect(failures).toEqual([])
  })

  it("401 khi token sai", async () => {
    const failures: string[] = []
    for (const { method, url } of apiRoutes) {
      const res = await app.inject({
        method: method.toUpperCase() as "GET",
        url,
        headers: bearer("not-a-valid-jwt")
      })
      if (res.statusCode !== 401) {
        failures.push(`${method.toUpperCase()} ${url} -> ${res.statusCode}`)
      }
    }
    expect(failures).toEqual([])
  })

  it("route hạ tầng vẫn công khai", async () => {
    for (const url of ["/api/v1/healthz"]) {
      expect((await app.inject({ method: "GET", url })).statusCode).toBe(200)
    }
  })
})
