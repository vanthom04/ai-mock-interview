import { afterEach, beforeEach, expect, it, vi } from "vitest"
import {
  ANSWER_MAX_LENGTH,
  type InterviewState,
  type InterviewTurn
} from "@mock-interview/contracts"
import { configureApiAuth } from "@/shared/api/api-client"
import {
  answerTurn,
  finishInterview,
  getInterview,
  pendingTurn,
  restoreInterview,
  startInterview
} from "./interview-api"

const ID = "12345678-1234-4234-8234-123456789abc"
const TURN_ID = "12345678-1234-4234-8234-123456789abd"
const BASE = "/api/v1/interviews/" + ID
const TURN: InterviewTurn = {
  id: TURN_ID,
  sequenceNo: 1,
  mainQuestionNo: 1,
  kind: "MAIN",
  questionText: "Giới thiệu về bạn?",
  status: "AWAITING_ANSWER",
  answerText: null,
  askedAt: "2026-12-25T00:00:00.000Z",
  answeredAt: null
}
const STATE: InterviewState = {
  id: ID,
  status: "IN_PROGRESS",
  role: "BACKEND",
  level: "JUNIOR",
  interviewType: "TECHNICAL",
  language: "vi",
  durationMinutes: 15,
  maxQuestions: 5,
  startedAt: TURN.askedAt,
  endsAt: "2026-12-25T00:15:00.000Z",
  endedAt: null,
  endReason: null,
  turns: [TURN]
}
const SAVED: InterviewTurn = {
  ...TURN,
  status: "ANSWERED",
  answerText: "Tôi là lập trình viên.",
  answeredAt: "2026-12-25T00:01:00.000Z"
}
const NEXT = {
  ...TURN,
  id: "12345678-1234-4234-8234-123456789abe",
  sequenceNo: 2,
  questionText: "Bạn dùng ngôn ngữ nào?"
}
const http = vi.fn<typeof fetch>()

function reply(overrides: Partial<InterviewState> = {}) {
  http.mockResolvedValueOnce(
    Response.json({
      data: { ...STATE, ...overrides },
      error: null,
      meta: { correlationId: "test" }
    })
  )
}

beforeEach(() => {
  http.mockReset()
  vi.stubGlobal("fetch", http)
  configureApiAuth({ getToken: async () => "test", getSessionVersion: () => 1 }, vi.fn())
})

afterEach(() => {
  vi.unstubAllGlobals()
})

it("bắt đầu bằng JWT và giữ nguyên endsAt từ server", async () => {
  reply()
  expect(await startInterview(ID)).toEqual(STATE)
  const [path, init] = http.mock.calls[0]
  expect(path).toBe(BASE + "/start")
  expect(init?.method).toBe("POST")
  expect(init?.body).toBeUndefined()
  expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer test")
})

it("tải lại phiên có câu đang chờ mà không khởi động lại", async () => {
  reply({ turns: [SAVED, NEXT] })
  expect(pendingTurn(await restoreInterview(ID))).toEqual(NEXT)
  expect(http).toHaveBeenCalledExactlyOnceWith(BASE, expect.objectContaining({ method: "GET" }))
})

it("GET thuần chỉ đọc khi chưa có câu tiếp theo", async () => {
  reply({ turns: [SAVED] })
  expect(pendingTurn(await getInterview(ID))).toBeUndefined()
  expect(http).toHaveBeenCalledTimes(1)
})

it("khôi phục sau khi đã lưu câu trả lời, không gửi lại nội dung và không lặp vô hạn", async () => {
  reply({ turns: [SAVED] })
  reply({ turns: [SAVED] })
  await restoreInterview(ID)
  expect(http).toHaveBeenCalledTimes(2)
  const [path, init] = http.mock.calls[1]
  expect(path).toBe(BASE + "/next-question")
  expect(init?.method).toBe("POST")
  expect(init?.body).toBeUndefined()
  expect(new Headers(init?.headers).has("Content-Type")).toBe(false)
})

it("gửi đúng lượt, chỉ gửi text cuối và khôi phục câu kế nếu API trả lượt đã lưu", async () => {
  reply({ turns: [SAVED] })
  reply({ turns: [SAVED, NEXT] })
  expect(pendingTurn(await answerTurn(ID, TURN_ID, "  Tôi là lập trình viên. "))).toEqual(NEXT)
  expect(http).toHaveBeenNthCalledWith(
    1,
    BASE + "/turns/" + TURN_ID + "/answer",
    expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ answerText: SAVED.answerText })
    })
  )
  expect(http).toHaveBeenLastCalledWith(BASE + "/next-question", expect.anything())
})

it("giữ kết quả TIME_LIMIT khi gửi bản nháp lúc hết giờ", async () => {
  reply({ status: "COMPLETING", turns: [SAVED], endReason: "TIME_LIMIT" })
  expect(await answerTurn(ID, TURN_ID, "Tôi là lập trình viên.")).toMatchObject({
    endReason: "TIME_LIMIT"
  })
  expect(http).toHaveBeenCalledTimes(1)
})

it("kết thúc chủ động không gửi thêm câu trả lời", async () => {
  reply({ status: "COMPLETING", endReason: "USER_STOPPED", turns: [SAVED] })
  expect((await finishInterview(ID)).status).toBe("COMPLETING")
  expect(http).toHaveBeenCalledExactlyOnceWith(
    BASE + "/finish",
    expect.objectContaining({ method: "POST" })
  )
})

it.each(["DRAFT", "READY", "COMPLETING", "COMPLETED", "FAILED", "CANCELLED"] as const)(
  "không gọi AI khi khôi phục trạng thái %s",
  async (status) => {
    reply({ status, turns: [SAVED] })
    expect((await restoreInterview(ID)).status).toBe(status)
    expect(http).toHaveBeenCalledTimes(1)
  }
)

it.each([
  [409, "SESSION_INVALID_STATE"],
  [429, "TOO_MANY_REQUESTS"],
  [404, "NOT_FOUND"]
] as const)("giữ nguyên lỗi API %i để giao diện xử lý", async (status, code) => {
  http.mockResolvedValueOnce(
    Response.json(
      { data: null, error: { code, message: "Lỗi phiên" }, meta: { correlationId: "test" } },
      { status }
    )
  )
  const action = status === 409 ? answerTurn(ID, TURN_ID, "Nội dung khác") : startInterview(ID)
  await expect(action).rejects.toMatchObject({ status, code })
  expect(http).toHaveBeenCalledTimes(1)
})

it("chặn ID sai, câu rỗng và câu quá dài trước khi gửi", async () => {
  await expect(startInterview("../users/me")).rejects.toMatchObject({ status: 422 })
  await expect(answerTurn(ID, "../finish", "abc")).rejects.toMatchObject({ status: 422 })
  for (const text of ["  ", "a".repeat(ANSWER_MAX_LENGTH + 1)])
    await expect(answerTurn(ID, TURN_ID, text)).rejects.toMatchObject({ status: 422 })
  expect(http).not.toHaveBeenCalled()
})

it("từ chối phản hồi sai contract hoặc thuộc phiên khác", async () => {
  http.mockResolvedValueOnce(Response.json({ data: STATE }))
  reply({ id: TURN_ID })
  await expect(getInterview(ID)).rejects.toThrow("không khớp")
  await expect(restoreInterview(ID)).rejects.toThrow("không khớp")
})

it("hủy khi rời phòng, không khôi phục từ phản hồi về muộn", async () => {
  const controller = new AbortController()
  http.mockImplementationOnce(async () => {
    controller.abort()
    return Response.json({
      data: { ...STATE, turns: [SAVED] },
      error: null,
      meta: { correlationId: "test" }
    })
  })
  await expect(restoreInterview(ID, controller.signal)).rejects.toMatchObject({
    name: "AbortError"
  })
  expect(http).toHaveBeenCalledTimes(1)
})

it("mất kết nối sau khi gửi thì chỉ khôi phục khi được yêu cầu, không tự gửi lại", async () => {
  http.mockRejectedValueOnce(new TypeError("Mất kết nối"))
  reply({ turns: [SAVED] })
  reply({ turns: [SAVED, NEXT] })
  await expect(answerTurn(ID, TURN_ID, "Tôi là lập trình viên.")).rejects.toThrow("Mất kết nối")
  expect(http).toHaveBeenCalledTimes(1)
  expect(pendingTurn(await restoreInterview(ID))).toEqual(NEXT)
  expect(http.mock.calls.map(([path]) => path)).toEqual([
    BASE + "/turns/" + TURN_ID + "/answer",
    BASE,
    BASE + "/next-question"
  ])
})

it("không tạo thêm câu khi start trả lại phiên đang chạy có lượt chờ", async () => {
  reply({ turns: [SAVED, NEXT] })
  expect(pendingTurn(await startInterview(ID))).toEqual(NEXT)
  expect(http).toHaveBeenCalledTimes(1)
})
