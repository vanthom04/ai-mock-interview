import type {
  CandidateProfile,
  CriterionKey,
  ReportDraft,
  InterviewerMove,
  InterviewLevel,
  InterviewPlan,
  InterviewTopic,
  InterviewRole,
  InterviewType,
  JdSummary,
  Language
} from "@mock-interview/contracts"

// Không gửi lại toàn bộ CV: chỉ hồ sơ đã trích, tóm tắt JD và vài lượt gần nhất
export interface PlanContext {
  maxQuestions: number
  durationMinutes: number
  role: InterviewRole
  level: InterviewLevel
  interviewType: InterviewType
  language: Language
  candidate: CandidateProfile
  jd: JdSummary | null
}

export interface InterviewContext extends PlanContext {
  currentTopic: InterviewTopic | null
  nextTopic: InterviewTopic | null
  askedQuestions: string[]
  recentTurns: { question: string; answer: string | null }[]
}

export interface ReportContext extends Pick<
  PlanContext,
  "role" | "level" | "language" | "interviewType" | "durationMinutes"
> {
  snapshot: Record<string, unknown>
  transcript: { turnId: string; question: string; answer: string }[]
  rubric: { key: CriterionKey; weight: number }[]
}

export interface LlmResult<T> {
  data: T
  // Lưu cùng kết quả để truy vết
  modelId: string
  promptVersion: string
}

export interface AiAttempt {
  provider: "gemini" | "fake"
  modelId: string
  latencyMs: number
  outcome: "OK" | "TIMEOUT" | "ERROR" | "INVALID_OUTPUT"
  inputTokens: number | null
  outputTokens: number | null
}

export type UsageListener = (attempt: AiAttempt) => void

/** Adapter thật phải validate output của model theo schema trước khi trả về. */
export interface LlmPort {
  evaluateInterview: (
    context: ReportContext,
    onUsage?: UsageListener
  ) => Promise<LlmResult<ReportDraft>>
  analyzeCv: (cvText: string, onUsage?: UsageListener) => Promise<LlmResult<CandidateProfile>>
  summarizeJd: (jdText: string, onUsage?: UsageListener) => Promise<LlmResult<JdSummary>>
  planInterview: (
    context: PlanContext,
    onUsage?: UsageListener
  ) => Promise<LlmResult<InterviewPlan>>
  interviewerMove: (
    context: InterviewContext,
    onUsage?: UsageListener
  ) => Promise<LlmResult<InterviewerMove>>
}
