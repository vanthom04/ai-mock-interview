// Giới hạn của phiên (docs/architecture.md)
export const INTERVIEW_LIMITS = {
  maxQuestions: 12,
  maxFollowUpsPerQuestion: 2,
  maxFollowUpsTotal: 6
} as const

export const ANSWER_GRACE_SECONDS = 30
export const MIN_QUESTION_SECONDS = 60
