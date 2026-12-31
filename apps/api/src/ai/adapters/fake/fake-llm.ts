import { samplePlan } from "@/modules/interview/domain/interview-plan"
import type { LlmPort, LlmResult, UsageListener } from "@/ai/ports/llm-port"

const toFakeResult = <T>(onUsage: UsageListener | undefined, data: T): Promise<LlmResult<T>> => {
  onUsage?.({
    provider: "fake",
    modelId: "fake",
    inputTokens: null,
    outputTokens: null,
    latencyMs: 0,
    outcome: "OK"
  })
  return Promise.resolve({ data, modelId: "fake", promptVersion: "fake" })
}

export const createFakeLlm = (): LlmPort => ({
  evaluateInterview: ({ rubric, transcript, language }, onUsage) => {
    const evidence = transcript
      .slice(0, 1)
      .map(({ turnId, answer }) => ({ turnId, quote: answer.slice(0, 100) }))
    const summary = language === "vi" ? "[mẫu] Báo cáo luyện tập" : "[sample] Practice report"
    return toFakeResult(onUsage, {
      criteria: rubric.map(({ key }) => ({ key, score: 7, reason: summary, evidence })),
      strengths: [],
      improvements: [],
      actionPlan: [],
      summary
    })
  },
  analyzeCv: (cvText, onUsage) =>
    toFakeResult(onUsage, {
      // Trích từ đầu vào để còn lại sau filterCvEvidence, nếu không CV nào cũng FAILED
      skills: [{ name: "TypeScript", evidence: cvText.slice(0, 100) }],
      experience: [
        {
          title: "[mẫu] Backend Developer",
          organization: null,
          period: null,
          summary: "[mẫu] Xây dựng REST API",
          evidence: "[mẫu] Backend Developer"
        }
      ],
      projects: [
        {
          name: "[mẫu] Dự án bán hàng",
          summary: "[mẫu] API quản lý đơn hàng",
          technologies: ["Node.js", "PostgreSQL"],
          evidence: "[mẫu] Dự án bán hàng"
        }
      ],
      education: [
        {
          institution: "[mẫu] Đại học",
          degree: null,
          period: null,
          evidence: "[mẫu] Học vấn"
        }
      ],
      gaps: ["[mẫu] Chưa nêu kinh nghiệm viết test"]
    }),

  summarizeJd: (_jdText, onUsage) =>
    toFakeResult(onUsage, {
      title: "[mẫu] Backend Developer",
      responsibilities: ["[mẫu] Phát triển REST API"],
      requiredSkills: ["Node.js", "PostgreSQL"],
      niceToHave: ["Docker"],
      seniorityHints: ["[mẫu] 1–2 năm kinh nghiệm"]
    }),

  planInterview: ({ interviewType, language }, onUsage) =>
    toFakeResult(onUsage, samplePlan(interviewType, language)),
  interviewerMove: ({ language, nextTopic, recentTurns }, onUsage) => {
    const answer = recentTurns.at(-1)?.answer
    return toFakeResult(onUsage, {
      quickEvaluation:
        answer === undefined || answer === null
          ? null
          : { sufficientEvidence: answer.length >= 40, note: "[mẫu] Đánh giá theo độ dài" },
      followUpQuestion:
        language === "en"
          ? "Could you give a specific example?"
          : "[mẫu] Bạn có thể nêu một ví dụ cụ thể không?",
      nextQuestion: nextTopic?.openingQuestion ?? null
    })
  }
})
