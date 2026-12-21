import type { FastifyInstance } from "fastify"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { bearer, closeTestApp, getTestApp } from "../helpers/app.js"
import { signTestToken } from "../helpers/jwt.js"

const { upsert, findByUserId } = vi.hoisted(() => ({ upsert: vi.fn(), findByUserId: vi.fn() }))

vi.mock("@/modules/auth/user-profile-repository", () => ({
  createUserProfileRepository: () => ({ upsert, findByUserId })
}))

const userId = "11111111-1111-4111-8111-111111111111"
const savedAt = new Date("2026-12-04T00:00:00.000Z")
const body = { fullName: "Người Dùng Thử", targetRole: "BACKEND", experienceYears: 2 }

describe("PUT /api/v1/users/me/profile", () => {
  let app: FastifyInstance

  beforeAll(async () => {
    app = await getTestApp()
  })
  afterAll(closeTestApp)

  beforeEach(() => {
    upsert.mockReset()
    upsert.mockImplementation((id: string, values: typeof body) =>
      Promise.resolve({ userId: id, ...values, createdAt: savedAt, updatedAt: savedAt })
    )
  })

  const put = async (payload: object) => {
    const token = await signTestToken({ sub: userId })
    return app.inject({
      method: "PUT",
      url: "/api/v1/users/me/profile",
      headers: bearer(token),
      payload
    })
  }

  it("lưu hồ sơ và trả envelope không kèm userId", async () => {
    const res = await put(body)

    expect(res.statusCode).toBe(200)
    expect(res.json().data).toEqual({
      ...body,
      createdAt: savedAt.toISOString(),
      updatedAt: savedAt.toISOString()
    })
    expect(upsert).toHaveBeenCalledWith(userId, body)
  })

  it("chuẩn hóa khoảng trắng trong họ tên", async () => {
    await put({ ...body, fullName: "  Người   Dùng \t Thử  " })

    expect(upsert).toHaveBeenCalledWith(userId, body)
  })

  it("lấy userId từ token, bỏ qua userId trong body", async () => {
    await put({ ...body, userId: "22222222-2222-4222-8222-222222222222" })

    expect(upsert).toHaveBeenCalledWith(userId, body)
  })

  it.each([
    ["tên toàn khoảng trắng", { ...body, fullName: "   " }],
    ["vị trí lạ", { ...body, targetRole: "DEVOPS" }],
    ["số năm quá 50", { ...body, experienceYears: 51 }],
    ["thiếu vị trí", { fullName: "A", experienceYears: 1 }]
  ])("trả 422 khi %s", async (_name, payload) => {
    const res = await put(payload)

    expect(res.statusCode).toBe(422)
    expect(res.json().error.code).toBe("VALIDATION_ERROR")
    expect(upsert).not.toHaveBeenCalled()
  })
})

describe("GET /api/v1/users/me/profile", () => {
  let app: FastifyInstance

  beforeAll(async () => {
    app = await getTestApp()
  })
  afterAll(closeTestApp)

  beforeEach(() => {
    findByUserId.mockReset()
  })

  const get = async () => {
    const token = await signTestToken({ sub: userId })
    return app.inject({ method: "GET", url: "/api/v1/users/me/profile", headers: bearer(token) })
  }

  it("trả hồ sơ của user trong token, không kèm userId", async () => {
    findByUserId.mockResolvedValue({ userId, ...body, createdAt: savedAt, updatedAt: savedAt })

    const res = await get()

    expect(res.statusCode).toBe(200)
    expect(res.json().data).toEqual({
      ...body,
      createdAt: savedAt.toISOString(),
      updatedAt: savedAt.toISOString()
    })
    expect(findByUserId).toHaveBeenCalledWith(userId)
  })

  it("trả 404 khi chưa có hồ sơ", async () => {
    findByUserId.mockResolvedValue(undefined)

    const res = await get()

    expect(res.statusCode).toBe(404)
    expect(res.json().error.code).toBe("NOT_FOUND")
  })

  it("trả 401 khi không có token", async () => {
    const res = await app.inject({ method: "GET", url: "/api/v1/users/me/profile" })

    expect(res.statusCode).toBe(401)
    expect(findByUserId).not.toHaveBeenCalled()
  })
})
