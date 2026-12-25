import { INTERVIEW_TYPES, LANGUAGES } from "@mock-interview/contracts"
import {
  isValidPlan,
  normalizeQuestion,
  samplePlan
} from "@/modules/interview/domain/interview-plan"
import { describe, expect, it } from "vitest"

import {
  selectTopics,
  decideNextTurn,
  sessionDeadline,
  startOfLocalDay
} from "@/modules/interview/domain/orchestrator"

const plan = samplePlan("TECHNICAL", "vi")
const topics = { currentTopic: plan.topics[0] ?? null, remaining: plan.topics.slice(1) }
const limits = { maxQuestions: 3, maxFollowUpsPerQuestion: 2, maxFollowUpsTotal: 3 }
const move = {
  quickEvaluation: { sufficientEvidence: false, note: "thiếu ví dụ" },
  followUpQuestion: "Ví dụ cụ thể?",
  nextQuestion: "Câu tiếp theo?"
}
const turn = (mainQuestionNo: number, kind: "MAIN" | "FOLLOW_UP" = "MAIN") => ({
  mainQuestionNo,
  questionText: "Câu đã hỏi?",
  questionMeta: {},
  kind
})

describe("decideNextTurn", () => {
  it("hỏi sâu khi câu trả lời thiếu bằng chứng và còn ngân sách", () => {
    expect(decideNextTurn(move, [turn(1)], limits, topics)).toEqual({
      kind: "FOLLOW_UP",
      mainQuestionNo: 1,
      questionText: "Ví dụ cụ thể?",
      topicId: "intro",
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
    expect(decideNextTurn(proposal, turns, limits, topics)).toMatchObject({
      kind: "MAIN",
      mainQuestionNo: (turns.at(-1)?.mainQuestionNo ?? 0) + 1,
      questionText: "Câu tiếp theo?"
    })
  })

  it("kết thúc khi đã đủ số câu chính", () => {
    const done = { ...move, followUpQuestion: null }

    expect(decideNextTurn(done, [turn(1), turn(2), turn(3)], limits, topics)).toBeNull()
  })

  it("dùng câu dự phòng khi AI không trả được", () => {
    expect(decideNextTurn(undefined, [turn(1)], limits, topics)).toMatchObject({
      mainQuestionNo: 2,
      isFallback: true,
      questionText: expect.stringMatching(/\?$/)
    })
    expect(decideNextTurn(undefined, [], limits, topics)).toMatchObject({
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

it.each([move, { ...move, followUpQuestion: null }])(
  "T8: câu chính hoặc hỏi sâu trùng thì dùng chủ đề chưa hỏi",
  (proposal) => {
    const repeated = {
      ...proposal,
      nextQuestion: "CÂU ĐÃ  HỎI!",
      followUpQuestion: proposal.followUpQuestion ? "Câu đã hỏi...".normalize("NFD") : null
    }
    const history = [turn(1)]
    expect(decideNextTurn(repeated, history, limits, topics)).toMatchObject({
      kind: "MAIN",
      topicId: "design",
      isFallback: true
    })
    expect(normalizeQuestion("  Câu   ĐÃ, hỏi?!".normalize("NFD"))).toBe("câu đã hỏi")
  }
)

it("T8: bỏ qua câu mở đầu trùng, dùng bộ dự phòng và dừng khi hết câu", () => {
  const queue = selectTopics(plan, [], "vi")
  const history = plan.topics.map((t) => ({ ...turn(1), questionText: t.openingQuestion }))
  expect(decideNextTurn(undefined, history, limits, queue)).toMatchObject({ topicId: "reserve-1" })
  const all = queue.remaining.map((t) => ({ ...turn(1), questionText: t.openingQuestion }))
  expect(decideNextTurn(undefined, all, limits, queue)).toBeNull()
})

it.each(INTERVIEW_TYPES.flatMap((type) => LANGUAGES.map((language) => ({ type, language }))))(
  "T9: $type / $language tuân thủ kế hoạch và giới hạn 12/2/6",
  ({ type, language }) => {
    const sample = samplePlan(type, language)
    expect(isValidPlan(sample, type)).toBe(true)
    expect(sample.topics[0]?.openingQuestion).toContain(language === "vi" ? "vai trò" : "role")
    const phases = sample.topics.map((t) => t.phase)
    expect(phases.includes("BEHAVIORAL")).toBe(type !== "TECHNICAL")
    expect(phases.includes("TECHNICAL_CORE")).toBe(type !== "BEHAVIORAL")
    const full = {
      ...sample,
      topics: [...sample.topics, ...sample.topics, ...sample.topics]
        .slice(0, 12)
        .map((topic, i) => ({ ...topic, id: String(i) }))
    }
    const history = [turn(1)]
    const generous = { maxQuestions: 20, maxFollowUpsPerQuestion: 10, maxFollowUpsTotal: 10 }
    for (let i = 0; i < 25; i++) {
      const next = decideNextTurn(
        { ...move, nextQuestion: `Main ${i}`, followUpQuestion: `Deep ${i}` },
        history,
        generous,
        selectTopics(full, history, language)
      )
      if (!next) break
      history.push({
        ...turn(next.mainQuestionNo, next.kind),
        questionText: next.questionText,
        questionMeta: { topicId: next.topicId }
      })
    }
    expect(history.filter((t) => t.kind === "MAIN")).toHaveLength(12)
    const deep = history.filter((t) => t.kind === "FOLLOW_UP")
    expect(deep.map((t) => t.mainQuestionNo)).toEqual([1, 1, 2, 2, 3, 3])
  }
)

it("T9: loại kế hoạch sai loại, sai kích thước hoặc trùng id", () => {
  expect(isValidPlan(plan, "MIXED")).toBe(false)
  expect(isValidPlan(plan, "BEHAVIORAL")).toBe(false)
  expect(isValidPlan({ ...plan, topics: plan.topics.slice(0, 3) }, "TECHNICAL")).toBe(false)
  expect(isValidPlan({ ...plan, topics: [...plan.topics, plan.topics[0]] }, "TECHNICAL")).toBe(
    false
  )
})
