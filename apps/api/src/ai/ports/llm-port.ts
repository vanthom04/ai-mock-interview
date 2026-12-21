import type {
  CandidateProfile,
  InterviewerMove,
  InterviewLevel,
  InterviewRole,
  InterviewType,
  JdSummary,
  Language
} from "@mock-interview/contracts"

// Không gửi lại toàn bộ CV: chỉ hồ sơ đã trích, tóm tắt JD và vài lượt gần nhất
export interface InterviewContext {
  role: InterviewRole
  level: InterviewLevel
  interviewType: InterviewType
  language: Language
  candidate: CandidateProfile
  jd: JdSummary | null
  askedQuestions: string[]
  recentTurns: { question: string; answer: string | null }[]
}

export interface LlmResult<T> {
  data: T
  // Lưu cùng kết quả để truy vết
  modelId: string
  promptVersion: string
}

/** Adapter thật phải validate output của model theo schema trước khi trả về. */
export interface LlmPort {
  analyzeCv: (cvText: string) => Promise<LlmResult<CandidateProfile>>
  summarizeJd: (jdText: string) => Promise<LlmResult<JdSummary>>
  interviewerMove: (context: InterviewContext) => Promise<LlmResult<InterviewerMove>>
}
