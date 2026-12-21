import type { InterviewerMove, Language, TurnKind } from "@mock-interview/contracts"

import { FALLBACK_QUESTIONS } from "./fallback-questions"

// Giờ Việt Nam (UTC+7, không đổi giờ mùa)
const LOCAL_OFFSET_MS = 7 * 60 * 60_000
const DAY_MS = 24 * 60 * 60_000

export interface TurnLimits {
  maxQuestions: number
  maxFollowUpsPerQuestion: number
  maxFollowUpsTotal: number
}

export interface PlannedTurn {
  kind: TurnKind
  mainQuestionNo: number
  questionText: string
  topic: string | null
  isFallback: boolean
}

export const sessionDeadline = (startedAt: Date, durationMinutes: number): Date =>
  new Date(startedAt.getTime() + durationMinutes * 60_000)

export const startOfLocalDay = (now: Date): Date =>
  new Date(Math.floor((now.getTime() + LOCAL_OFFSET_MS) / DAY_MS) * DAY_MS - LOCAL_OFFSET_MS)

/** Quyết định lượt tiếp theo; null nghĩa là kết thúc. `move` undefined khi AI lỗi. */
export const decideNextTurn = (
  move: InterviewerMove | undefined,
  turns: readonly { mainQuestionNo: number; kind: TurnKind }[],
  limits: TurnLimits,
  language: Language
): PlannedTurn | null => {
  const current = turns.at(-1)?.mainQuestionNo ?? 0
  const followUps = turns.filter((turn) => turn.kind === "FOLLOW_UP")
  const canFollowUp =
    current > 0 &&
    followUps.length < limits.maxFollowUpsTotal &&
    followUps.filter((turn) => turn.mainQuestionNo === current).length <
      limits.maxFollowUpsPerQuestion

  if (
    canFollowUp &&
    move?.followUpQuestion != null &&
    move.quickEvaluation?.sufficientEvidence === false
  ) {
    return {
      kind: "FOLLOW_UP",
      mainQuestionNo: current,
      questionText: move.followUpQuestion,
      topic: move.topic,
      isFallback: false
    }
  }

  if (current >= limits.maxQuestions) return null

  const fallbacks = FALLBACK_QUESTIONS[language]
  return {
    kind: "MAIN",
    mainQuestionNo: current + 1,
    questionText: move?.nextQuestion ?? fallbacks[current % fallbacks.length] ?? fallbacks[0],
    topic: move?.topic ?? null,
    isFallback: move === undefined
  }
}
