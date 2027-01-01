import type { LlmPort } from "@/ai/ports/llm-port"

import { env } from "@/config/env"
import { createFakeLlm } from "@/ai/adapters/fake/fake-llm"
import { createGeminiLlm } from "@/ai/adapters/gemini/gemini-llm"

type LlmConfig = Pick<typeof env, "GEMINI_API_KEY" | "GEMINI_MODEL" | "NODE_ENV"> &
  Partial<Pick<typeof env, "GEMINI_INTERVIEW_MODEL" | "GEMINI_INTERVIEW_FALLBACK_MODEL">>

/** Có khóa thì dùng Gemini, không thì dùng adapter giả (không cho phép ở production). */
export const createLlm = (config: LlmConfig = env): LlmPort => {
  if (config.GEMINI_API_KEY !== "") {
    return createGeminiLlm({
      apiKey: config.GEMINI_API_KEY,
      model: config.GEMINI_MODEL,
      interviewModel: config.GEMINI_INTERVIEW_MODEL ?? "gemini-3.1-flash-lite",
      interviewFallbackModel: config.GEMINI_INTERVIEW_FALLBACK_MODEL ?? "gemini-3.5-flash-lite"
    })
  }
  if (config.NODE_ENV === "production") {
    throw new Error("GEMINI_API_KEY is required in production")
  }
  return createFakeLlm()
}
