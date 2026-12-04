import { pgEnum } from "drizzle-orm/pg-core"

import {
  AI_TASKS,
  CV_FILE_TYPES,
  INTERVIEW_LEVELS,
  INTERVIEW_ROLES,
  INTERVIEW_TYPES,
  LANGUAGES,
  PARSE_STATUSES,
  SESSION_END_REASONS,
  SESSION_STATUSES,
  TURN_KINDS,
  TURN_NEXT_ACTIONS,
  TURN_STATUSES
} from "@mock-interview/contracts"

// Enum Postgres dựng từ hằng trong contracts để API và DB dùng chung một nguồn
export const interviewRoleEnum = pgEnum("interview_role", INTERVIEW_ROLES)
export const interviewLevelEnum = pgEnum("interview_level", INTERVIEW_LEVELS)
export const interviewTypeEnum = pgEnum("interview_type", INTERVIEW_TYPES)
export const interviewLanguageEnum = pgEnum("interview_language", LANGUAGES)
export const sessionStatusEnum = pgEnum("session_status", SESSION_STATUSES)
export const sessionEndReasonEnum = pgEnum("session_end_reason", SESSION_END_REASONS)
export const parseStatusEnum = pgEnum("parse_status", PARSE_STATUSES)
export const cvFileTypeEnum = pgEnum("cv_file_type", CV_FILE_TYPES)
export const turnKindEnum = pgEnum("turn_kind", TURN_KINDS)
export const turnStatusEnum = pgEnum("turn_status", TURN_STATUSES)
export const turnNextActionEnum = pgEnum("turn_next_action", TURN_NEXT_ACTIONS)
export const aiTaskEnum = pgEnum("ai_task", AI_TASKS)
