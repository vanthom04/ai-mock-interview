import type { InterviewTopic, Language } from "@mock-interview/contracts"

const FALLBACK_QUESTIONS: Record<Language, readonly [string, ...string[]]> = {
  vi: [
    "Bạn hãy giới thiệu một dự án gần đây và vai trò của bạn trong đó?",
    "Bạn đã vượt qua trở ngại lớn nhất trong dự án như thế nào?",
    "Bạn kiểm tra chất lượng công việc của mình bằng cách nào?",
    "Bạn dựa vào đâu để ưu tiên các yêu cầu mâu thuẫn?",
    "Bạn đã giảm rủi ro cho dự án bằng cách nào?",
    "Gần đây bạn tự học điều gì mới và áp dụng ra sao?"
  ],
  en: [
    "Can you describe a recent project and your role in it?",
    "How did you overcome the biggest obstacle in the project?",
    "How do you check the quality of your work?",
    "How do you prioritize conflicting requirements?",
    "How did you reduce risk in the project?",
    "What have you learned on your own recently and how did you apply it?"
  ]
}

export const reserveTopics = (language: Language): InterviewTopic[] =>
  FALLBACK_QUESTIONS[language].map((openingQuestion, index) => ({
    id: `reserve-${index + 1}`,
    phase: "DEEP_DIVE",
    title: language === "vi" ? "Kinh nghiệm dự án" : "Project experience",
    objective: language === "vi" ? "Làm rõ kinh nghiệm thực tế" : "Explore practical experience",
    openingQuestion
  }))
