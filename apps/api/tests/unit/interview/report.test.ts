import { expect, it, vi } from "vitest"
import type { ReportDraft, InterviewType } from "@mock-interview/contracts"
import type { ReportContext, UsageListener } from "@/ai/ports/llm-port"
import { createGeminiLlm } from "@/ai/adapters/gemini/gemini-llm"
import { scoreReport, rubricFor } from "@/modules/evaluation/rubric"

const sample = (interviewType: InterviewType = "MIXED", count = 6) => {
  const transcript = Array.from({ length: count }, (_, i) => ({
    turnId: String(i),
    question: "Câu hỏi?",
    answer: i === 0 ? "Tôi dùng\n  chỉ mục".normalize("NFD") : "Đã kiểm thử"
  }))
  const context: ReportContext = {
    role: "BACKEND",
    level: "FRESHER",
    language: "vi",
    durationMinutes: 30,
    interviewType,
    snapshot: {},
    transcript,
    rubric: rubricFor(interviewType)
  }
  const scores = {
    TECHNICAL_KNOWLEDGE: 8,
    PROBLEM_SOLVING: 6,
    CV_JD_RELEVANCE: 7,
    ANSWER_STRUCTURE: null,
    COMMUNICATION: 9
  }
  const evidence = [{ turnId: "0", quote: "dùng chỉ mục" }]
  const draft: ReportDraft = {
    criteria: context.rubric.map(({ key }) => ({
      key,
      score: scores[key],
      reason: "Lý do",
      evidence: scores[key] === null ? [] : evidence
    })),
    summary: "Kết quả",
    strengths: [],
    improvements: [],
    actionPlan: []
  }
  return { context, draft }
}

it.each([
  ["MIXED", 6, 7.4, 0.85, 0.85],
  ["BEHAVIORAL", 3, 6.9, 50 / 65, 0.38]
] as const)(
  "T10: %s tính lại trọng số và độ tin cậy",
  (type, count, overallScore, coverage, confidence) => {
    const { context, draft } = sample(type, count)
    expect(scoreReport(draft, context)).toMatchObject({ overallScore, coverage, confidence })
  }
)
it("T11: bỏ trích dẫn sai lượt, ngoài phiên, rỗng hoặc không có trong câu trả lời", () => {
  const { context, draft } = sample()
  const invalid = [
    { turnId: "1", quote: "dùng chỉ mục" },
    { turnId: "khác", quote: "dùng chỉ mục" },
    { turnId: "0", quote: "  " },
    { turnId: "0", quote: "Câu hỏi?" }
  ]
  draft.criteria = draft.criteria.map((item) =>
    item.key === "TECHNICAL_KNOWLEDGE" ? { ...item, evidence: invalid } : item
  )
  draft.strengths = [{ text: "Bịa", evidence: invalid }]
  draft.improvements = [{ text: "Giữ", evidence: [...invalid, { turnId: "1", quote: "kiểm thử" }] }]
  const report = scoreReport(draft, context)
  expect(report?.criteria[0]).toMatchObject({ score: null, evidence: [] })
  expect(report).toMatchObject({
    coverage: 0.5,
    overallScore: 6.9,
    strengths: [],
    improvements: [{ text: "Giữ", evidence: [{ turnId: "1", quote: "kiểm thử" }] }]
  })
})
it("T13: không có điểm nếu dưới hai lượt hoặc coverage dưới 0,5", () => {
  const { context, draft } = sample()
  expect(scoreReport(draft, { ...context, transcript: context.transcript.slice(0, 1) })).toBeNull()
  draft.criteria = draft.criteria.map((item) => ({
    ...item,
    evidence: item.key === "TECHNICAL_KNOWLEDGE" ? item.evidence : []
  }))
  expect(scoreReport(draft, context)).toBeNull()
})
const gemini = (draft: ReportDraft) => {
  const fetchFn = vi.fn<typeof fetch>().mockImplementation(async () =>
    Response.json({
      candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(draft) }] } }]
    })
  )
  return { llm: createGeminiLlm({ apiKey: "test", model: "test", fetchFn }), fetchFn }
}
it("T11: dùng chung một hạn chót và chỉ sửa một lần trước khi lọc", async () => {
  const { context, draft } = sample()
  draft.improvements = [{ text: "Sai", evidence: [{ turnId: "khác", quote: "Không có" }] }]
  const { llm, fetchFn } = gemini(draft)
  const usage = vi.fn<UsageListener>()
  const result = await llm.evaluateInterview(context, usage)
  expect(fetchFn).toHaveBeenCalledTimes(2)
  expect(fetchFn.mock.calls[0]?.[1]?.signal).toBe(fetchFn.mock.calls[1]?.[1]?.signal)
  expect(usage.mock.calls.map((call) => call[0].outcome)).toEqual(["INVALID_OUTPUT", "OK"])
  expect(scoreReport(result.data, context)?.improvements).toEqual([])
})
it("T13: từ chối bộ tiêu chí trùng sau lần sửa", async () => {
  const { context, draft } = sample()
  draft.criteria = draft.criteria.map((item) => ({ ...item, key: "COMMUNICATION" }))
  const { llm, fetchFn } = gemini(draft)
  await expect(llm.evaluateInterview(context)).rejects.toThrow()
  expect(fetchFn).toHaveBeenCalledTimes(2)
})
