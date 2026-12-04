import { describe, expect, it } from "vitest"

import {
  decideNextTurn,
  sessionDeadline,
  startOfLocalDay
} from "@/modules/interview/domain/orchestrator"

const limits = { maxQuestions: 3, maxFollowUpsPerQuestion: 2, maxFollowUpsTotal: 3 }
const move = {
  quickEvaluation: { sufficientEvidence: false, note: "thiếu ví dụ" },
  followUpQuestion: "Ví dụ cụ thể?",
  nextQuestion: "Câu tiếp theo?",
  topic: "database"
}
const turn = (mainQuestionNo: number, kind: "MAIN" | "FOLLOW_UP" = "MAIN") => ({
  mainQuestionNo,
  kind
})

describe("decideNextTurn", () => {
  it("hỏi sâu khi câu trả lời thiếu bằng chứng và còn ngân sách", () => {
    expect(decideNextTurn(move, [turn(1)], limits, "vi")).toEqual({
      kind: "FOLLOW_UP",
      mainQuestionNo: 1,
      questionText: "Ví dụ cụ thể?",
      topic: "database",
      isFallback: false
    })
  })

  it.each([
    [
      "đủ bằng chứng",
      { ...move, quickEvaluation: { sufficientEvidence: true, note: "ổn" } },
      [turn(1)]
    ],
    ["model không đề xuất follow-up", { ...move, followUpQuestion: null }, [turn(1)]],
    ["hết follow-up của câu", move, [turn(1), turn(1, "FOLLOW_UP"), turn(1, "FOLLOW_UP")]],
    [
      "hết follow-up của phiên",
      move,
      [turn(1), turn(1, "FOLLOW_UP"), turn(1, "FOLLOW_UP"), turn(1, "FOLLOW_UP"), turn(2)]
    ]
  ])("chuyển câu chính khi %s", (_name, proposal, turns) => {
    expect(decideNextTurn(proposal, turns, limits, "vi")).toMatchObject({
      kind: "MAIN",
      mainQuestionNo: (turns.at(-1)?.mainQuestionNo ?? 0) + 1,
      questionText: "Câu tiếp theo?"
    })
  })

  it("kết thúc khi đã đủ số câu chính", () => {
    const done = { ...move, followUpQuestion: null }

    expect(decideNextTurn(done, [turn(1), turn(2), turn(3)], limits, "vi")).toBeNull()
  })

  it("dùng câu dự phòng khi AI không trả được", () => {
    expect(decideNextTurn(undefined, [turn(1)], limits, "en")).toMatchObject({
      mainQuestionNo: 2,
      isFallback: true,
      questionText: expect.stringMatching(/\?$/)
    })
    expect(decideNextTurn(undefined, [], limits, "vi")).toMatchObject({
      mainQuestionNo: 1,
      isFallback: true
    })
  })
})

describe("thời gian", () => {
  it("hạn của phiên tính từ lúc bắt đầu", () => {
    expect(sessionDeadline(new Date("2026-12-04T10:00:00Z"), 15).toISOString()).toBe(
      "2026-12-04T10:15:00.000Z"
    )
  })

  it("ngày tính theo giờ Việt Nam", () => {
    // 01:00 ngày 05/12 giờ VN
    expect(startOfLocalDay(new Date("2026-12-04T18:00:00Z")).toISOString()).toBe(
      "2026-12-04T17:00:00.000Z"
    )
  })
})
