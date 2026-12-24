import {
  CandidateProfileSchema,
  InterviewerMoveSchema,
  JdSummarySchema
} from "@mock-interview/contracts"
import { Type, type Static, type TSchema } from "typebox"
import { Value } from "typebox/value"

import type { LlmPort, LlmResult } from "@/ai/ports/llm-port"

import { AiProviderTimeoutError, BadGatewayError } from "@/common/errors"
import {
  CV_PROFILE_PROMPT,
  INTERVIEW_PROMPT,
  JD_SUMMARY_PROMPT,
  PROMPT_VERSION
} from "@/ai/prompts/v1"

const BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models"
const CV_TIMEOUT_MS = 60_000
const JD_TIMEOUT_MS = 25_000
// Người dùng đang chờ câu hỏi: quá hạn thì dùng câu dự phòng
const INTERVIEW_TIMEOUT_MS = 20_000
// Lỗi mạng và lỗi đầu ra dùng chung một lần thử lại
const MAX_ATTEMPTS = 2

const ResponseSchema = Type.Object({
  candidates: Type.Optional(
    Type.Array(
      Type.Object({
        finishReason: Type.Optional(Type.String()),
        content: Type.Optional(
          Type.Object({
            parts: Type.Optional(
              Type.Array(
                Type.Object({
                  text: Type.Optional(Type.String()),
                  thought: Type.Optional(Type.Boolean())
                })
              )
            )
          })
        )
      })
    )
  ),
  modelVersion: Type.Optional(Type.String())
})

export interface GeminiOptions {
  apiKey: string
  model: string
  fetchFn?: typeof fetch
}

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

export const createGeminiLlm = ({ apiKey, model, fetchFn = fetch }: GeminiOptions): LlmPort => {
  const call = async (body: object, signal: AbortSignal, canRetry: boolean) => {
    let response: Response
    let payload: unknown
    try {
      response = await fetchFn(`${BASE_URL}/${model}:generateContent`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": apiKey
        },
        body: JSON.stringify(body),
        signal
      })
      payload = response.ok ? await response.json() : undefined
    } catch (error) {
      if (signal.aborted || (error instanceof Error && error.name === "TimeoutError")) {
        throw new AiProviderTimeoutError()
      }
      if (canRetry) return undefined
      throw new BadGatewayError("Gemini")
    }

    // Chỉ ghi mã HTTP: nội dung lỗi có thể lặp lại dữ liệu gửi lên
    if (signal.aborted) throw new AiProviderTimeoutError()
    if (!response.ok) {
      await response.body?.cancel()
      if (canRetry && (response.status === 429 || response.status >= 500)) return undefined
      throw new BadGatewayError(`Gemini HTTP ${response.status}`)
    }
    if (!Value.Check(ResponseSchema, payload)) return undefined
    return payload
  }

  const generate = async <T extends TSchema>(
    schema: T,
    instruction: string,
    document: string,
    timeoutMs: number
  ): Promise<LlmResult<Static<T>>> => {
    const signal = AbortSignal.timeout(timeoutMs)
    const parts = [{ text: `<document>\n${document}\n</document>` }]

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
      if (signal.aborted) throw new AiProviderTimeoutError()
      const response = await call(
        {
          systemInstruction: { parts: [{ text: instruction }] },
          contents: [{ role: "user", parts }],
          generationConfig: { responseMimeType: "application/json", responseJsonSchema: schema }
        },
        signal,
        attempt < MAX_ATTEMPTS
      )
      if (!response) continue

      const candidate = response.candidates?.[0]
      const text = (candidate?.content?.parts ?? [])
        .filter((part) => part.thought !== true)
        .map((part) => part.text ?? "")
        .join("")
      const data = candidate?.finishReason === "STOP" ? parseJson(text) : undefined

      if (Value.Check(schema, data)) {
        return { data, modelId: response.modelVersion ?? model, promptVersion: PROMPT_VERSION }
      }

      const problems = Value.Errors(schema, data)
        .slice(0, 5)
        .map((issue) => `${issue.instancePath}: ${issue.message}`)
        .join("; ")
      parts[1] = { text: `Kết quả trước không hợp lệ (${problems}). Trả lại JSON đúng schema.` }
    }

    throw new BadGatewayError("Gemini returned invalid output")
  }

  return {
    analyzeCv: (cvText) =>
      generate(CandidateProfileSchema, CV_PROFILE_PROMPT, cvText, CV_TIMEOUT_MS),
    summarizeJd: (jdText) => generate(JdSummarySchema, JD_SUMMARY_PROMPT, jdText, JD_TIMEOUT_MS),
    interviewerMove: (context) =>
      generate(
        InterviewerMoveSchema,
        INTERVIEW_PROMPT,
        JSON.stringify(context),
        INTERVIEW_TIMEOUT_MS
      )
  }
}
