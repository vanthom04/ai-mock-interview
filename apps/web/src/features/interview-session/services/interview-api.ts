import {
  AnswerTurnBodySchema,
  InterviewParamsSchema,
  InterviewStateResponseSchema,
  TurnParamsSchema,
  type InterviewState
} from "@mock-interview/contracts"
import { Value } from "typebox/value"
import { ApiError, apiFetch } from "@/shared/api/api-client"

async function requestState(
  id: string,
  suffix: string,
  signal?: AbortSignal,
  body?: string
): Promise<InterviewState> {
  if (!Value.Check(InterviewParamsSchema, { id })) {
    throw new ApiError(422, "ID phiên phỏng vấn không hợp lệ.", "VALIDATION_ERROR")
  }
  const response = await apiFetch(`/api/v1/interviews/${id}${suffix}`, {
    method: suffix ? "POST" : "GET",
    signal,
    ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body })
  })
  const result: unknown = await response.json()
  signal?.throwIfAborted()
  if (
    !Value.Check(InterviewStateResponseSchema, result) ||
    result.data.id.toLowerCase() !== id.toLowerCase()
  ) {
    throw new Error("Phản hồi không khớp với phiên phỏng vấn.")
  }
  return result.data
}

export function pendingTurn(state: InterviewState) {
  return state.status === "IN_PROGRESS"
    ? state.turns.find((turn) => turn.status === "AWAITING_ANSWER")
    : undefined
}

// Chỉ khôi phục một lần khi server đã lưu câu trả lời nhưng chưa có câu kế.
function recoverQuestion(state: InterviewState, signal?: AbortSignal) {
  if (
    state.status !== "IN_PROGRESS" ||
    pendingTurn(state) ||
    state.turns.at(-1)?.status !== "ANSWERED"
  )
    return state
  return requestState(state.id, "/next-question", signal)
}

export function getInterview(id: string, signal?: AbortSignal) {
  return requestState(id, "", signal)
}

export async function restoreInterview(id: string, signal?: AbortSignal) {
  return recoverQuestion(await getInterview(id, signal), signal)
}

export async function startInterview(id: string, signal?: AbortSignal) {
  return recoverQuestion(await requestState(id, "/start", signal), signal)
}

export async function answerTurn(id: string, turnId: string, text: string, signal?: AbortSignal) {
  const body = { answerText: text.trim() }
  if (!Value.Check(TurnParamsSchema, { id, turnId }) || !Value.Check(AnswerTurnBodySchema, body)) {
    throw new ApiError(422, "Lượt hoặc nội dung trả lời không hợp lệ.", "VALIDATION_ERROR")
  }
  const state = await requestState(id, `/turns/${turnId}/answer`, signal, JSON.stringify(body))
  return recoverQuestion(state, signal)
}

export function finishInterview(id: string, signal?: AbortSignal) {
  return requestState(id, "/finish", signal)
}
