import { enumSchema } from "./common/enum-schema"

export const INTERVIEW_ROLES = ["BACKEND", "FRONTEND", "FULLSTACK"] as const
export type InterviewRole = (typeof INTERVIEW_ROLES)[number]
export const InterviewRoleSchema = enumSchema(INTERVIEW_ROLES)

export const INTERVIEW_LEVELS = ["FRESHER", "JUNIOR", "MIDDLE", "SENIOR"] as const
export type InterviewLevel = (typeof INTERVIEW_LEVELS)[number]
export const InterviewLevelSchema = enumSchema(INTERVIEW_LEVELS)

export const INTERVIEW_TYPES = ["TECHNICAL", "BEHAVIORAL", "MIXED"] as const
export type InterviewType = (typeof INTERVIEW_TYPES)[number]
export const InterviewTypeSchema = enumSchema(INTERVIEW_TYPES)

export const LANGUAGES = ["vi", "en"] as const
export type Language = (typeof LANGUAGES)[number]
export const LanguageSchema = enumSchema(LANGUAGES)

export const SESSION_DURATIONS_MINUTES = [15, 30, 45] as const
export type SessionDurationMinutes = (typeof SESSION_DURATIONS_MINUTES)[number]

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

// Lý do kết thúc phiên (FR-08), dùng để tính confidence của báo cáo
export const SESSION_END_REASONS = [
  "TIME_LIMIT",
  "QUESTION_LIMIT",
  "USER_STOPPED",
  "CONNECTION_LOST",
  "SYSTEM_ERROR"
] as const
export type SessionEndReason = (typeof SESSION_END_REASONS)[number]
export const SessionEndReasonSchema = enumSchema(SESSION_END_REASONS)

// Trạng thái xử lý CV (parse bất đồng bộ)
export const PARSE_STATUSES = ["PROCESSING", "READY", "FAILED"] as const
export type ParseStatus = (typeof PARSE_STATUSES)[number]
export const ParseStatusSchema = enumSchema(PARSE_STATUSES)

export const CV_FILE_TYPES = ["PDF", "DOCX"] as const
export type CvFileType = (typeof CV_FILE_TYPES)[number]
export const CvFileTypeSchema = enumSchema(CV_FILE_TYPES)

// Lượt hỏi-đáp
export const TURN_KINDS = ["MAIN", "FOLLOW_UP"] as const
export type TurnKind = (typeof TURN_KINDS)[number]
export const TurnKindSchema = enumSchema(TURN_KINDS)

export const TURN_STATUSES = ["AWAITING_ANSWER", "ANSWERED", "SILENT", "INTERRUPTED"] as const
export type TurnStatus = (typeof TURN_STATUSES)[number]
export const TurnStatusSchema = enumSchema(TURN_STATUSES)

export const TURN_NEXT_ACTIONS = ["FOLLOW_UP", "NEXT_TOPIC", "END"] as const
export type TurnNextAction = (typeof TURN_NEXT_ACTIONS)[number]
export const TurnNextActionSchema = enumSchema(TURN_NEXT_ACTIONS)

// Loại tác vụ AI, dùng cho log chi phí
export const AI_TASKS = [
  "CV_PROFILE",
  "JD_SUMMARY",
  "INTERVIEW_PLAN",
  "NEXT_QUESTION",
  "QUICK_EVAL",
  "FINAL_REPORT",
  "STT",
  "TTS"
] as const
export type AiTask = (typeof AI_TASKS)[number]
export const AiTaskSchema = enumSchema(AI_TASKS)
