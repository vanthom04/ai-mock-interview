import {
  InterviewPlanSchema,
  type InterviewPlan,
  type InterviewType,
  type InterviewTopic,
  type Language
} from "@mock-interview/contracts"
import { Value } from "typebox/value"

export const normalizeQuestion = (text: string) =>
  text.normalize("NFC").toLowerCase().replace(/\p{P}/gu, "").replace(/\s+/gu, " ").trim()

export const isValidPlan = (plan: unknown, type: InterviewType): plan is InterviewPlan => {
  if (!Value.Check(InterviewPlanSchema, plan)) return false
  const ids = new Set<string>()
  const phases = new Set(plan.topics.map((topic) => topic.phase))
  for (const topic of plan.topics) {
    if (
      !topic.id.trim() ||
      topic.id !== topic.id.trim() ||
      topic.id.startsWith("reserve-") ||
      ids.has(topic.id) ||
      !topic.title.trim() ||
      !topic.objective.trim() ||
      !normalizeQuestion(topic.openingQuestion)
    )
      return false
    ids.add(topic.id)
  }
  if (type === "MIXED") return phases.has("TECHNICAL_CORE") && phases.has("BEHAVIORAL")
  return !phases.has(type === "TECHNICAL" ? "BEHAVIORAL" : "TECHNICAL_CORE")
}

export const samplePlan = (type: InterviewType, language: Language): InterviewPlan => {
  const topic = (
    id: string,
    phase: InterviewTopic["phase"],
    vi: [string, string, string],
    en: [string, string, string]
  ): InterviewTopic => {
    const [title, objective, openingQuestion] = language === "vi" ? vi : en
    return { id, phase, title, objective, openingQuestion }
  }
  const design = topic(
    "design",
    "TECHNICAL_CORE",
    [
      "Thiết kế",
      "Giải thích lựa chọn kiến trúc",
      "Bạn đã chọn kiến trúc nào cho dự án gần nhất và vì sao?"
    ],
    [
      "Design",
      "Explain architecture choices",
      "Why did you choose the architecture of your latest project?"
    ]
  )
  const teamwork = topic(
    "team",
    "BEHAVIORAL",
    ["Làm việc nhóm", "Xử lý bất đồng", "Hãy kể về một lần bạn giải quyết bất đồng trong nhóm?"],
    ["Teamwork", "Resolve disagreements", "How did you resolve a disagreement on your team?"]
  )
  return {
    schemaVersion: 1,
    topics: [
      topic(
        "intro",
        "WARM_UP",
        ["Giới thiệu", "Làm rõ vai trò", "Bạn đảm nhiệm vai trò gì trong dự án gần nhất?"],
        [
          "Introduction",
          "Clarify responsibilities",
          "What was your role in your most recent project?"
        ]
      ),
      type === "BEHAVIORAL" ? teamwork : design,
      type === "TECHNICAL"
        ? topic(
            "testing",
            "TECHNICAL_CORE",
            [
              "Kiểm thử",
              "Đánh giá cách chọn ca kiểm thử",
              "Bạn chọn ca kiểm thử nào cho chức năng quan trọng nhất?"
            ],
            [
              "Testing",
              "Assess test coverage",
              "How did you select tests for your most critical feature?"
            ]
          )
        : type === "MIXED"
          ? teamwork
          : topic(
              "feedback",
              "BEHAVIORAL",
              [
                "Phản hồi",
                "Tiếp nhận góp ý",
                "Lần gần nhất bạn thay đổi cách làm việc sau góp ý là khi nào?"
              ],
              ["Feedback", "Act on feedback", "When did feedback last change how you work?"]
            ),
      topic(
        "impact",
        "DEEP_DIVE",
        ["Kết quả", "Xác minh tác động", "Bạn đo hiệu quả của thay đổi đó như thế nào?"],
        ["Impact", "Verify results", "How did you measure the impact of that change?"]
      ),
      topic(
        "reflection",
        "CLOSING",
        ["Nhìn lại", "Rút kinh nghiệm", "Nếu bắt đầu lại dự án, bạn sẽ thay đổi điều gì?"],
        [
          "Reflection",
          "Identify lessons",
          "What would you change if you started the project again?"
        ]
      )
    ]
  }
}
