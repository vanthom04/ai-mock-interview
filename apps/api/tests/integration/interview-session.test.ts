import type { FastifyInstance } from "fastify"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { createFakeLlm } from "@/ai/adapters/fake/fake-llm"
import { bearer, closeTestApp, getTestApp } from "../helpers/app.js"
import { signTestToken } from "../helpers/jwt.js"

const mocks = vi.hoisted(() => ({
  planInterview: vi.fn(),
  find: vi.fn(),
  closeExpired: vi.fn(),
  hasActive: vi.fn(),
  saveNext: vi.fn(),
  countStartedSince: vi.fn(),
  start: vi.fn(),
  saveAnswer: vi.fn(),
  end: vi.fn(),
  findProfile: vi.fn(),
  findCv: vi.fn(),
  findJd: vi.fn()
}))

vi.mock("@/jobs/job-queue", () => ({ createJobQueue: () => vi.fn() }))
vi.mock("@/ai/create-llm", () => ({
  createLlm: () => ({ ...createFakeLlm(), planInterview: mocks.planInterview })
}))

vi.mock("@/modules/interview/interview-repository", () => ({
  createInterviewRepository: () => ({
    find: mocks.find,
    closeExpired: mocks.closeExpired,
    hasActive: mocks.hasActive,
    saveNext: mocks.saveNext,
    countStartedSince: mocks.countStartedSince,
    start: mocks.start,
    saveAnswer: mocks.saveAnswer,
    end: mocks.end
  })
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
const sessionId = "55555555-5555-4555-8555-555555555555"
const turnId = "66666666-6666-4666-8666-666666666666"
const base = `/api/v1/interviews/${sessionId}`
const profile = { skills: [], experience: [], projects: [], education: [], gaps: [] }

const session = (overrides: object = {}) => ({
  id: sessionId,
  userId,
  status: "IN_PROGRESS",
  version: 3,
  cvId: "44444444-4444-4444-8444-444444444444",
  jdId: null,
  role: "BACKEND",
  level: "FRESHER",
  interviewType: "TECHNICAL",
  language: "vi",
  durationMinutes: 30,
  maxQuestions: 12,
  maxFollowUpsPerQuestion: 2,
  maxFollowUpsTotal: 6,
  startedAt: new Date(),
  endedAt: null,
  endReason: null,
  contextSnapshot: { candidate: profile, jd: null },
  ...overrides
})
const turn = {
  id: turnId,
  sequenceNo: 1,
  mainQuestionNo: 1,
  kind: "MAIN",
  questionText: "Câu 1?",
  questionMeta: {},
  status: "AWAITING_ANSWER",
  answerText: null,
  askedAt: new Date(),
  answeredAt: null,
  quickEvaluation: null
}
const found = (overrides: object = {}, turns: object[] = [turn]) => ({
  now: new Date(),
  session: session(overrides),
  turns
})
const ready = () => found({ status: "READY", startedAt: null, contextSnapshot: null }, [])

describe("phiên phỏng vấn text", () => {
  let app: FastifyInstance

  beforeAll(async () => {
    app = await getTestApp()
  })
  afterAll(closeTestApp)

  beforeEach(() => {
    vi.resetAllMocks()
    mocks.planInterview.mockImplementation(createFakeLlm().planInterview)
    mocks.findProfile.mockResolvedValue({ userId })
    mocks.findCv.mockResolvedValue({ parseStatus: "READY", profile })
    mocks.find.mockResolvedValue(found())
    mocks.countStartedSince.mockResolvedValue(0)
    mocks.closeExpired.mockResolvedValue([])
    mocks.start.mockResolvedValue(true)
    mocks.saveAnswer.mockResolvedValue(true)
    mocks.end.mockResolvedValue(true)
  })

  const call = async (method: "GET" | "POST", url: string, payload?: object) => {
    const token = await signTestToken({ sub: userId })
    return app.inject({
      method,
      url,
      headers: bearer(token),
      ...(payload === undefined ? {} : { payload })
    })
  }
  const answer = (answerText = "Tôi đã dùng index để tăng tốc truy vấn.") =>
    call("POST", `${base}/turns/${turnId}/answer`, { answerText })

  it("GET trả trạng thái phiên, không lộ đánh giá nhanh", async () => {
    const res = await call("GET", base)

    expect(res.statusCode).toBe(200)
    expect(res.json().data).toMatchObject({ id: sessionId, status: "IN_PROGRESS" })
    expect(res.json().data.turns).toHaveLength(1)
    expect(res.json().data.turns[0]).not.toHaveProperty("quickEvaluation")
    expect(res.json().data).not.toHaveProperty("contextSnapshot")
    expect(mocks.find).toHaveBeenCalledWith(sessionId, userId)
  })

  it.each([
    ["GET", base],
    ["POST", `${base}/start`],
    ["POST", `${base}/next-question`],
    ["POST", `${base}/finish`]
  ] as const)("%s %s trả 404 khi phiên không thuộc người dùng", async (method, url) => {
    mocks.find.mockResolvedValue(undefined)

    expect((await call(method, url)).statusCode).toBe(404)
  })

  describe("start", () => {
    beforeEach(() => {
      mocks.find.mockResolvedValueOnce(ready())
    })

    it("dùng kế hoạch mẫu khi AI hết thời gian", async () => {
      mocks.planInterview.mockRejectedValueOnce(new Error("timeout"))
      expect((await call("POST", `${base}/start`)).statusCode).toBe(200)
      expect(mocks.planInterview).toHaveBeenCalledOnce()
      expect(mocks.start).toHaveBeenCalledWith(
        expect.anything(),
        expect.anything(),
        expect.objectContaining({ schemaVersion: 1 }),
        expect.objectContaining({
          questionMeta: expect.objectContaining({ source: "fallback", topicId: "intro" })
        })
      )
    })

    it("chụp ngữ cảnh, tạo câu hỏi đầu và chuyển IN_PROGRESS", async () => {
      const res = await call("POST", `${base}/start`)

      expect(res.statusCode).toBe(200)
      expect(res.json().data.status).toBe("IN_PROGRESS")
      expect(mocks.closeExpired).toHaveBeenCalledWith(userId)
      expect(mocks.start).toHaveBeenCalledWith(
        expect.objectContaining({ id: sessionId, version: 3 }),
        { candidate: profile, jd: null },
        expect.objectContaining({ schemaVersion: 1, topics: expect.any(Array) }),
        expect.objectContaining({
          sequenceNo: 1,
          mainQuestionNo: 1,
          kind: "MAIN",
          questionText: expect.stringContaining("vai trò"),
          questionMeta: expect.objectContaining({ source: "ai", modelId: "fake" })
        })
      )
    })

    it("trả 429 khi đã bắt đầu đủ 3 phiên trong ngày", async () => {
      mocks.countStartedSince.mockResolvedValue(3)

      const res = await call("POST", `${base}/start`)

      expect(res.statusCode).toBe(429)
      expect(mocks.start).not.toHaveBeenCalled()
    })

    it("trả 409 khi CV còn đang xử lý", async () => {
      mocks.findCv.mockResolvedValue({ parseStatus: "PROCESSING", profile: null })

      const res = await call("POST", `${base}/start`)

      expect(res.statusCode).toBe(409)
      expect(res.json().error.code).toBe("SESSION_INVALID_STATE")
    })

    it("trả 409 CONFLICT khi đang có phiên khác chạy", async () => {
      mocks.start.mockRejectedValue(
        new Error("query failed", { cause: Object.assign(new Error("dup"), { code: "23505" }) })
      )

      const res = await call("POST", `${base}/start`)

      expect(res.statusCode).toBe(409)
      expect(res.json().error.code).toBe("CONFLICT")
    })
  })

  it("start lại phiên đang chạy thì trả trạng thái hiện tại, không tạo gì", async () => {
    const res = await call("POST", `${base}/start`)

    expect(res.statusCode).toBe(200)
    expect(mocks.start).not.toHaveBeenCalled()
  })

  it("start phiên đã kết thúc trả 409", async () => {
    mocks.find.mockResolvedValue(found({ status: "COMPLETING" }))

    expect((await call("POST", `${base}/start`)).json().error.code).toBe("SESSION_INVALID_STATE")
  })

  it("next-question không nhận câu trả lời", async () => {
    const response = await call("POST", `${base}/next-question`, { answerText: "nhầm API" })
    expect(response.statusCode).toBe(422)
    expect(mocks.saveAnswer).not.toHaveBeenCalled()
    expect(mocks.saveNext).not.toHaveBeenCalled()
  })

  describe("answer", () => {
    it("lưu câu trả lời và câu hỏi tiếp theo", async () => {
      mocks.find
        .mockResolvedValueOnce(found())
        .mockResolvedValue(
          found({ version: 4 }, [{ ...turn, status: "ANSWERED", answerText: "ngắn" }])
        )
      const res = await answer("ngắn")
      expect(res.statusCode).toBe(200)
      expect(mocks.saveAnswer).toHaveBeenCalledWith(
        expect.objectContaining({ version: 3 }),
        turnId,
        "ngắn"
      )
      expect(mocks.saveNext).toHaveBeenCalledWith(
        expect.objectContaining({ version: 4 }),
        turnId,
        expect.objectContaining({ sufficientEvidence: false }),
        expect.objectContaining({ sequenceNo: 2, mainQuestionNo: 1, kind: "FOLLOW_UP" })
      )
    })

    it("hết số câu thì không tạo lượt mới", async () => {
      mocks.find.mockResolvedValue(
        found({ maxQuestions: 1, maxFollowUpsTotal: 0 }, [
          { ...turn, status: "ANSWERED", answerText: "đã trả lời" }
        ])
      )
      await call("POST", `${base}/next-question`)
      expect(mocks.saveNext).toHaveBeenCalledWith(
        expect.anything(),
        turnId,
        expect.anything(),
        null
      )
    })

    it("trả 409 khi lượt đã được trả lời ở nơi khác", async () => {
      mocks.saveAnswer.mockResolvedValue(false)

      expect((await answer()).statusCode).toBe(409)
    })

    it("trả 409 khi lượt không còn chờ trả lời", async () => {
      mocks.find.mockResolvedValue(found({}, [{ ...turn, status: "ANSWERED" }]))

      expect((await answer()).statusCode).toBe(409)
      expect(mocks.saveAnswer).not.toHaveBeenCalled()
    })

    it.each([[""], ["   "], ["a".repeat(5001)]])("trả 422 với câu trả lời %#", async (text) => {
      expect((await answer(text)).statusCode).toBe(422)
      expect(mocks.saveAnswer).not.toHaveBeenCalled()
    })
  })

  describe("finish", () => {
    it("kết thúc sớm với USER_STOPPED", async () => {
      const res = await call("POST", `${base}/finish`)

      expect(res.statusCode).toBe(200)
      expect(mocks.end).toHaveBeenCalledWith(expect.objectContaining({ id: sessionId, userId }))
    })

    it("gọi lại khi đã COMPLETING thì không đổi gì", async () => {
      mocks.find.mockResolvedValue(found({ status: "COMPLETING" }))

      expect((await call("POST", `${base}/finish`)).statusCode).toBe(200)
      expect(mocks.end).not.toHaveBeenCalled()
    })

    it("trả 409 khi phiên chưa bắt đầu", async () => {
      mocks.find.mockResolvedValue(ready())

      expect((await call("POST", `${base}/finish`)).statusCode).toBe(409)
    })
  })
})
