import type { Language } from "@mock-interview/contracts"

// shortcut: bộ câu chung dùng khi AI lỗi, lặp lại sau 6 câu; thay bằng câu theo interview plan khi có plan
export const FALLBACK_QUESTIONS: Record<Language, readonly [string, ...string[]]> = {
  vi: [
    "Bạn hãy giới thiệu một dự án gần đây và vai trò của bạn trong đó?",
    "Khó khăn kỹ thuật lớn nhất bạn từng gặp là gì và bạn giải quyết thế nào?",
    "Bạn thường kiểm thử mã của mình như thế nào?",
    "Khi bất đồng ý kiến kỹ thuật với đồng đội, bạn xử lý ra sao?",
    "Bạn đã từng cải thiện hiệu năng của một hệ thống như thế nào?",
    "Gần đây bạn tự học điều gì mới và áp dụng ra sao?"
  ],
  en: [
    "Can you describe a recent project and your role in it?",
    "What was the hardest technical problem you faced and how did you solve it?",
    "How do you usually test your code?",
    "How do you handle a technical disagreement with a teammate?",
    "Can you tell me about a time you improved the performance of a system?",
    "What have you learned on your own recently and how did you apply it?"
  ]
}
