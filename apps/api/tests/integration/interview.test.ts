import type { FastifyInstance } from "fastify"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { bearer, closeTestApp, getTestApp } from "../helpers/app.js"
import { signTestToken } from "../helpers/jwt.js"

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  findProfile: vi.fn(),
  findCv: vi.fn(),
  findJd: vi.fn()
}))

vi.mock("@/modules/interview/interview-repository", () => ({
  createInterviewRepository: () => ({ create: mocks.create })
}))
vi.mock("@/modules/auth/user-profile-repository", () => ({
  createUserProfileRepository: () => ({ findByUserId: mocks.findProfile })
}))
vi.mock("@/modules/cv/cv-repository", () => ({
  createCvRepository: () => ({ findOwned: mocks.findCv })
}))
vi.mock("@/modules/job-description/job-description-repository", () => ({
  createJobDescriptionRepository: () => ({ findOwned: mocks.findJd })
}))

const userId = "11111111-1111-4111-8111-111111111111"
const cvId = "44444444-4444-4444-8444-444444444444"
const jdId = "33333333-3333-4333-8333-333333333333"
const interviewId = "55555555-5555-4555-8555-555555555555"
const savedAt = new Date("2026-12-04T00:00:00.000Z")
const body = {
  cvId,
  role: "BACKEND",
  level: "FRESHER",
  interviewType: "TECHNICAL",
  durationMinutes: 30,
  language: "vi"
}

describe("POST /api/v1/interviews", () => {
  let app: FastifyInstance

  beforeAll(async () => {
    app = await getTestApp()
  })
  afterAll(closeTestApp)

  beforeEach(() => {
    vi.resetAllMocks()
    mocks.findProfile.mockResolvedValue({ userId })
    mocks.findCv.mockResolvedValue({ id: cvId, parseStatus: "READY" })
    mocks.findJd.mockResolvedValue({ id: jdId })
    mocks.create.mockImplementation((values: object) =>
      Promise.resolve({ ...values, id: interviewId, version: 1, createdAt: savedAt })
    )
  })

  const post = async (payload: object) => {
    const token = await signTestToken({ sub: userId })
    return app.inject({
      method: "POST",
      url: "/api/v1/interviews",
      headers: bearer(token),
      payload
    })
  }

  it("tạo phiên READY khi CV đã phân tích xong, kèm giới hạn mặc định", async () => {
    const res = await post(body)

    expect(res.statusCode).toBe(201)
    expect(res.json().data).toEqual({
      ...body,
      id: interviewId,
      status: "READY",
      version: 1,
      jdId: null,
      storeAudio: false,
      createdAt: savedAt.toISOString()
    })
    expect(mocks.create).toHaveBeenCalledWith({
      ...body,
      userId,
      status: "READY",
      jdId: null,
      storeAudio: false,
      maxQuestions: 12,
      maxFollowUpsPerQuestion: 2,
      maxFollowUpsTotal: 6
    })
    expect(mocks.findJd).not.toHaveBeenCalled()
  })

  it("tạo phiên DRAFT khi CV còn đang xử lý", async () => {
    mocks.findCv.mockResolvedValue({ id: cvId, parseStatus: "PROCESSING" })

    const res = await post(body)

    expect(res.statusCode).toBe(201)
    expect(res.json().data.status).toBe("DRAFT")
  })

  it("tìm CV và JD theo đúng chủ sở hữu từ token", async () => {
    const res = await post({ ...body, jdId, storeAudio: true, userId: jdId })

    expect(res.statusCode).toBe(201)
    expect(mocks.findCv).toHaveBeenCalledWith(cvId, userId)
    expect(mocks.findJd).toHaveBeenCalledWith(jdId, userId)
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({ userId, jdId, storeAudio: true })
    )
  })

  it.each([
    ["CV không tồn tại hoặc của người khác", "findCv", body],
    ["JD không tồn tại hoặc của người khác", "findJd", { ...body, jdId }]
  ] as const)("trả 404 khi %s", async (_name, lookup, payload) => {
    mocks[lookup].mockResolvedValue(undefined)

    const res = await post(payload)

    expect(res.statusCode).toBe(404)
    expect(res.json().error.code).toBe("NOT_FOUND")
    expect(mocks.create).not.toHaveBeenCalled()
  })

  it("trả 422 CV_PARSE_FAILED khi CV phân tích lỗi", async () => {
    mocks.findCv.mockResolvedValue({ id: cvId, parseStatus: "FAILED" })

    const res = await post(body)

    expect(res.statusCode).toBe(422)
    expect(res.json().error.code).toBe("CV_PARSE_FAILED")
    expect(mocks.create).not.toHaveBeenCalled()
  })

  it("trả 409 PROFILE_REQUIRED khi chưa có hồ sơ", async () => {
    mocks.findProfile.mockResolvedValue(undefined)

    const res = await post(body)

    expect(res.statusCode).toBe(409)
    expect(res.json().error.code).toBe("PROFILE_REQUIRED")
    expect(mocks.create).not.toHaveBeenCalled()
  })

  it.each([
    ["thiếu cvId", { ...body, cvId: undefined }],
    ["cvId không phải uuid", { ...body, cvId: "abc" }],
    ["thời lượng lạ", { ...body, durationMinutes: 20 }],
    ["ngôn ngữ lạ", { ...body, language: "fr" }]
  ])("trả 422 khi %s", async (_name, payload) => {
    const res = await post(payload)

    expect(res.statusCode).toBe(422)
    expect(res.json().error.code).toBe("VALIDATION_ERROR")
    expect(mocks.create).not.toHaveBeenCalled()
  })
})
