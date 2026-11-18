import { enumSchema } from "./common/enum-schema"

export const SESSION_STATUSES = [
  "DRAFT",
  "READY",
  "IN_PROGRESS",
  "COMPLETING",
  "COMPLETED",
  "FAILED",
  "CANCELLED"
] as const
export type SessionStatus = (typeof SESSION_STATUSES)[number]
export const SessionStatusSchema = enumSchema(SESSION_STATUSES)

export const INTERVIEW_TYPES = ["TECHNICAL", "BEHAVIORAL", "MIXED"] as const
export type InterviewType = (typeof INTERVIEW_TYPES)[number]
export const InterviewTypeSchema = enumSchema(INTERVIEW_TYPES)

export const INTERVIEW_ROLES = ["BACKEND", "FRONTEND", "FULLSTACK"] as const
export type InterviewRole = (typeof INTERVIEW_ROLES)[number]
export const InterviewRoleSchema = enumSchema(INTERVIEW_ROLES)

export const LANGUAGES = ["vi", "en"] as const
export type Language = (typeof LANGUAGES)[number]
export const LanguageSchema = enumSchema(LANGUAGES)

export const SESSION_DURATIONS_MINUTES = [15, 30, 45] as const
export type SessionDurationMinutes = (typeof SESSION_DURATIONS_MINUTES)[number]

// Cấp độ ứng tuyển (level) sẽ bổ sung khi chốt danh sách giá trị ở Sprint 0
