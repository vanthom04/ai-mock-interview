import type { LlmPort } from "@/ai/ports/llm-port"

import { env } from "@/config/env"
import { createFakeLlm } from "@/ai/adapters/fake/fake-llm"
import { createGeminiLlm } from "@/ai/adapters/gemini/gemini-llm"

type LlmConfig = Pick<typeof env, "GEMINI_API_KEY" | "GEMINI_MODEL" | "NODE_ENV">

/** Có khóa thì dùng Gemini, không thì dùng adapter giả (không cho phép ở production). */
export const createLlm = (config: LlmConfig = env): LlmPort => {
  if (config.GEMINI_API_KEY !== "") {
    return createGeminiLlm({ apiKey: config.GEMINI_API_KEY, model: config.GEMINI_MODEL })
  }
  if (config.NODE_ENV === "production") {
    throw new Error("GEMINI_API_KEY is required in production")
  }
  return createFakeLlm()
}
