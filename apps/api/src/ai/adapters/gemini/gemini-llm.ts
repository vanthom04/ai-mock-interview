import {
  CandidateProfileSchema,
  ReportDraftSchema,
  InterviewerMoveSchema,
  InterviewPlanSchema,
  JdSummarySchema
} from "@mock-interview/contracts"
import { Type, type Static, type TSchema } from "typebox"
import { Value } from "typebox/value"

import type { AiAttempt, LlmPort, LlmResult, UsageListener } from "@/ai/ports/llm-port"

import { reviewDraft } from "@/modules/evaluation/rubric"
import { AiProviderTimeoutError, BadGatewayError } from "@/common/errors"
import {
  REPORT_PROMPT,
  REPORT_PROMPT_VERSION,
  CV_PROFILE_PROMPT,
  INTERVIEW_PROMPT,
  JD_SUMMARY_PROMPT,
  CV_PROMPT_VERSION,
  JD_PROMPT_VERSION,
  PLAN_PROMPT_VERSION,
  MOVE_PROMPT_VERSION,
  PLAN_PROMPT
} from "@/ai/prompts/v1"

const BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models"
const CV_TIMEOUT_MS = 60_000
const JD_TIMEOUT_MS = 25_000
// Người dùng đang chờ câu hỏi: quá hạn thì dùng câu dự phòng
const INTERVIEW_TIMEOUT_MS = 20_000
// Lỗi mạng và lỗi đầu ra dùng chung một lần thử lại
const MAX_ATTEMPTS = 2

const TokenCount = Type.Optional(Type.Integer({ minimum: 0 }))
const UsageSchema = Type.Object({
  promptTokenCount: TokenCount,
  candidatesTokenCount: TokenCount,
  thoughtsTokenCount: TokenCount
})

const readTokenCounts = (metadata: unknown) => {
  const usage = Value.Check(UsageSchema, metadata) ? metadata : {}
  const { promptTokenCount, candidatesTokenCount, thoughtsTokenCount } = usage
  return {
    inputTokens: promptTokenCount ?? null,
    outputTokens:
      candidatesTokenCount === undefined && thoughtsTokenCount === undefined
        ? null
        : (candidatesTokenCount ?? 0) + (thoughtsTokenCount ?? 0)
  }
}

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
  modelVersion: Type.Optional(Type.String()),
  usageMetadata: Type.Optional(Type.Unknown())
})

export interface GeminiOptions {
  apiKey: string
  model: string
  interviewModel?: string
  interviewFallbackModel?: string
  fetchFn?: typeof fetch
}

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

export const createGeminiLlm = ({ apiKey, model, interviewModel, interviewFallbackModel, fetchFn = fetch }: GeminiOptions): LlmPort => {
  const call = async (body: object, signal: AbortSignal, canRetry: boolean, selectedModel: string) => {
    let response: Response
    let payload: unknown
    try {
      response = await fetchFn(`${BASE_URL}/${selectedModel}:generateContent`, {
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
      if (canRetry) return { retry: true, transient: false } as const
      throw new BadGatewayError("Gemini")
    }

    // Chỉ ghi mã HTTP: nội dung lỗi có thể lặp lại dữ liệu gửi lên
    if (signal.aborted) throw new AiProviderTimeoutError()
    if (!response.ok) {
      await response.body?.cancel()
      if (canRetry && (response.status === 429 || response.status >= 500))
        return { retry: true, transient: response.status === 429 || response.status === 503 } as const
      throw new BadGatewayError(`Gemini HTTP ${response.status}`)
    }
    return Value.Check(ResponseSchema, payload) ? payload : null
  }

  const generate = async <T extends TSchema>(
    schema: T,
    instruction: string,
    promptVersion: string,
    document: string,
    timeoutMs: number,
    onUsage?: UsageListener,
    validate?: (value: Static<T>, last: boolean) => boolean,
    preferredModel = model,
    fallbackModel?: string
  ): Promise<LlmResult<Static<T>>> => {
    const signal = AbortSignal.timeout(timeoutMs)
    const parts = [
      {
        text: `<document>\n${document.replace(/<(?=\/?document\b)/gi, "&lt;")}\n</document>`
      }
    ]
    let useFallback = false

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
      if (signal.aborted) throw new AiProviderTimeoutError()
      let outcome: AiAttempt["outcome"] = "ERROR"
      let response: Awaited<ReturnType<typeof call>> | undefined
      const startedAt = performance.now()
      let retryWaitMs = 0
      const selectedModel = attempt === MAX_ATTEMPTS && fallbackModel && useFallback ? fallbackModel : preferredModel
      try {
        response = await call(
          {
            systemInstruction: { parts: [{ text: instruction }] },
            contents: [{ role: "user", parts }],
            generationConfig: { responseMimeType: "application/json", responseJsonSchema: schema }
          },
          signal,
          attempt < MAX_ATTEMPTS,
          selectedModel
        )
        if (response && "retry" in response) {
          useFallback = response.transient
          if (response.transient && attempt < MAX_ATTEMPTS) {
            const waitStartedAt = performance.now()
            await new Promise<void>((resolve) => setTimeout(resolve, 300 + Math.floor(Math.random() * 301)))
            retryWaitMs = performance.now() - waitStartedAt
          }
          continue
        }
        outcome = "INVALID_OUTPUT"
        if (!response) continue

        const candidate = response.candidates?.[0]
        const text = (candidate?.content?.parts ?? [])
          .filter((part) => part.thought !== true)
          .map((part) => part.text ?? "")
          .join("")
        const data = candidate?.finishReason === "STOP" ? parseJson(text) : undefined

        if (Value.Check(schema, data)) {
          if (validate && !validate(data, attempt === MAX_ATTEMPTS)) {
            parts[1] = {
              text: "Sửa lại đúng các key trong rubric, mỗi key một lần. Mỗi điểm và nhận xét phải dẫn nguyên văn từ answer đúng turnId."
            }
            continue
          }
          outcome = "OK"
          return { data, modelId: response.modelVersion ?? selectedModel, promptVersion }
        }

        const problems = Value.Errors(schema, data)
          .slice(0, 5)
          .map((issue) => `${issue.instancePath}: ${issue.message}`)
          .join("; ")
        parts[1] = { text: `Kết quả trước không hợp lệ (${problems}). Trả lại JSON đúng schema.` }
      } catch (error) {
        if (error instanceof AiProviderTimeoutError) outcome = "TIMEOUT"
        throw error
      } finally {
        onUsage?.({
          provider: "gemini",
          modelId: response && "modelVersion" in response ? response.modelVersion ?? selectedModel : selectedModel,
          latencyMs: Math.round(performance.now() - startedAt - retryWaitMs),
          outcome,
          ...readTokenCounts(response && "usageMetadata" in response ? response.usageMetadata : undefined)
        })
      }
    }

    throw new BadGatewayError("Gemini returned invalid output")
  }

  return {
    evaluateInterview: (context, onUsage) =>
      generate(
        ReportDraftSchema,
        REPORT_PROMPT,
        REPORT_PROMPT_VERSION,
        JSON.stringify(context),
        50_000,
        onUsage,
        (draft, last) => {
          const reviewed = reviewDraft(draft, context)
          return reviewed !== null && (last || !reviewed.needsRepair)
        }
      ),
    analyzeCv: (cvText, onUsage) =>
      generate(
        CandidateProfileSchema,
        CV_PROFILE_PROMPT,
        CV_PROMPT_VERSION,
        cvText,
        CV_TIMEOUT_MS,
        onUsage
      ),
    summarizeJd: (jdText, onUsage) =>
      generate(
        JdSummarySchema,
        JD_SUMMARY_PROMPT,
        JD_PROMPT_VERSION,
        jdText,
        JD_TIMEOUT_MS,
        onUsage
      ),
    planInterview: (context, onUsage) =>
      generate(
        InterviewPlanSchema,
        PLAN_PROMPT,
        PLAN_PROMPT_VERSION,
        JSON.stringify(context),
        25_000,
        onUsage,
        undefined,
        interviewModel ?? model,
        interviewFallbackModel
      ),
    interviewerMove: (context, onUsage) =>
      generate(
        InterviewerMoveSchema,
        INTERVIEW_PROMPT,
        MOVE_PROMPT_VERSION,
        JSON.stringify(context),
        INTERVIEW_TIMEOUT_MS,
        onUsage,
        undefined,
        interviewModel ?? model,
        interviewFallbackModel
      )
  }
}
