// Giới hạn của phiên (docs/architecture.md)
export const INTERVIEW_LIMITS = {
  maxQuestions: 12,
  maxFollowUpsPerQuestion: 2,
  maxFollowUpsTotal: 6
} as const

// Rate limit khi thử nghiệm (docs/architecture.md)
export const MAX_SESSIONS_PER_DAY = 3
