import type { CandidateProfile, JdSummary } from "@mock-interview/contracts"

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
}
