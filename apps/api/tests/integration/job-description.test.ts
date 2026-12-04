import type { FastifyInstance } from "fastify"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { bearer, closeTestApp, getTestApp } from "../helpers/app.js"
import { signTestToken } from "../helpers/jwt.js"

const { create, findByUserId } = vi.hoisted(() => ({ create: vi.fn(), findByUserId: vi.fn() }))

vi.mock("@/modules/job-description/job-description-repository", () => ({
  createJobDescriptionRepository: () => ({ create })
}))
vi.mock("@/modules/auth/user-profile-repository", () => ({
  createUserProfileRepository: () => ({ findByUserId })
}))

const userId = "11111111-1111-4111-8111-111111111111"
const jdId = "33333333-3333-4333-8333-333333333333"
const savedAt = new Date("2026-12-04T00:00:00.000Z")

describe("POST /api/v1/job-descriptions", () => {
  let app: FastifyInstance

  beforeAll(async () => {
    app = await getTestApp()
  })
  afterAll(closeTestApp)

  beforeEach(() => {
    findByUserId.mockReset()
    findByUserId.mockResolvedValue({ userId })
    create.mockReset()
    create.mockImplementation((values: object) =>
      Promise.resolve({ ...values, id: jdId, createdAt: savedAt, updatedAt: savedAt })
    )
  })

  const post = async (payload: object) => {
    const token = await signTestToken({ sub: userId })
    return app.inject({
      method: "POST",
      url: "/api/v1/job-descriptions",
      headers: bearer(token),
      payload
    })
  }

  it("tạo JD, trả 201 kèm summary, không lộ rawText và userId", async () => {
    const res = await post({ title: "Backend", rawText: "Tuyển Backend" })

    expect(res.statusCode).toBe(201)
    const { data } = res.json()
    expect(data).toEqual({
      id: jdId,
      title: "Backend",
      summary: expect.objectContaining({ requiredSkills: expect.any(Array) }),
      createdAt: savedAt.toISOString()
    })
    expect(create).toHaveBeenCalledWith({
      userId,
      title: "Backend",
      rawText: "Tuyển Backend",
      summary: data.summary,
      summarySchemaVersion: 1,
      summaryPromptVersion: "fake",
      summaryModelId: "fake"
    })
  })

  it("làm sạch ký tự điều khiển, xuống dòng và khoảng trắng thừa", async () => {
    await post({ title: "   ", rawText: "  Dòng 1\r\nDòng\u0000 2\t.\u0007  " })

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ title: null, rawText: "Dòng 1\nDòng 2\t." })
    )
  })

  it("lấy userId từ token, bỏ qua userId trong body", async () => {
    await post({ rawText: "JD", userId: "22222222-2222-4222-8222-222222222222" })

    expect(create).toHaveBeenCalledWith(expect.objectContaining({ userId, title: null }))
  })

  it("trả 409 PROFILE_REQUIRED khi chưa có hồ sơ", async () => {
    findByUserId.mockResolvedValue(undefined)

    const res = await post({ rawText: "JD" })

    expect(res.statusCode).toBe(409)
    expect(res.json().error.code).toBe("PROFILE_REQUIRED")
    expect(create).not.toHaveBeenCalled()
  })

  it.each([
    ["thiếu rawText", {}],
    ["rawText toàn khoảng trắng", { rawText: "   " }],
    ["rawText chỉ có ký tự điều khiển", { rawText: "\u0000\u0007" }],
    ["rawText quá 20.000 ký tự", { rawText: "a".repeat(20_001) }],
    ["title quá 120 ký tự", { rawText: "JD", title: "a".repeat(121) }]
  ])("trả 422 khi %s", async (_name, payload) => {
    const res = await post(payload)

    expect(res.statusCode).toBe(422)
    expect(res.json().error.code).toBe("VALIDATION_ERROR")
    expect(create).not.toHaveBeenCalled()
  })
})
