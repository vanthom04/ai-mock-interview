import type { LlmPort, LlmResult } from "@/ai/ports/llm-port"

const toFakeResult = <T>(data: T): Promise<LlmResult<T>> => {
  return Promise.resolve({ data, modelId: "fake", promptVersion: "fake" })
}

export const createFakeLlm = (): LlmPort => ({
  analyzeCv: () =>
    toFakeResult({
      skills: [{ name: "TypeScript", evidence: "[mẫu] Kỹ năng: TypeScript" }],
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

  summarizeJd: () =>
    toFakeResult({
      title: "[mẫu] Backend Developer",
      responsibilities: ["[mẫu] Phát triển REST API"],
      requiredSkills: ["Node.js", "PostgreSQL"],
      niceToHave: ["Docker"],
      seniorityHints: ["[mẫu] 1–2 năm kinh nghiệm"]
    }),

  interviewerMove: ({ askedQuestions, recentTurns }) => {
    const answer = recentTurns.at(-1)?.answer
    return toFakeResult({
      quickEvaluation:
        answer === undefined || answer === null
          ? null
          : { sufficientEvidence: answer.length >= 40, note: "[mẫu] Đánh giá theo độ dài" },
      followUpQuestion: "[mẫu] Bạn có thể nêu một ví dụ cụ thể không?",
      nextQuestion: `[mẫu] Câu hỏi số ${askedQuestions.length + 1}?`,
      topic: "mẫu"
    })
  }
})
