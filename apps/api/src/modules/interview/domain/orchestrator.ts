import type {
  InterviewerMove,
  InterviewPlan,
  InterviewTopic,
  Language,
  TurnKind
} from "@mock-interview/contracts"

import { normalizeQuestion } from "./interview-plan"
import { INTERVIEW_LIMITS } from "./interview-limits"
import { reserveTopics } from "./fallback-questions"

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
  topicId: string | null
  isFallback: boolean
}

export const sessionDeadline = (startedAt: Date, durationMinutes: number): Date =>
  new Date(startedAt.getTime() + durationMinutes * 60_000)

export const startOfLocalDay = (now: Date): Date =>
  new Date(Math.floor((now.getTime() + LOCAL_OFFSET_MS) / DAY_MS) * DAY_MS - LOCAL_OFFSET_MS)

interface HistoryTurn {
  mainQuestionNo: number
  kind: TurnKind
  questionText: string
  questionMeta: Record<string, unknown>
}

export const selectTopics = (
  plan: InterviewPlan,
  turns: readonly HistoryTurn[],
  language: Language
) => {
  const last = turns.at(-1)
  const topics = [...plan.topics, ...reserveTopics(language)]
  const index = topics.findIndex((topic) => topic.id === last?.questionMeta["topicId"])
  // Phiên cũ chưa có topicId tiếp tục theo số câu chính đã hỏi.
  const offset = index >= 0 ? index + 1 : (last?.mainQuestionNo ?? 0)
  return { currentTopic: topics[offset - 1] ?? null, remaining: topics.slice(offset) }
}

export const decideNextTurn = (
  move: InterviewerMove | undefined,
  turns: readonly HistoryTurn[],
  limits: TurnLimits,
  { currentTopic, remaining }: { currentTopic: InterviewTopic | null; remaining: InterviewTopic[] }
): PlannedTurn | null => {
  const current = turns.at(-1)?.mainQuestionNo ?? 0
  const followUps = turns.filter((t) => t.kind === "FOLLOW_UP")
  const asked = new Set(turns.map((t) => normalizeQuestion(t.questionText)))
  const fresh = (text: string) => {
    const key = normalizeQuestion(text)
    return !!key && !asked.has(key)
  }
  const follow =
    current > 0 &&
    followUps.length < Math.min(limits.maxFollowUpsTotal, INTERVIEW_LIMITS.maxFollowUpsTotal) &&
    followUps.filter((t) => t.mainQuestionNo === current).length <
      Math.min(limits.maxFollowUpsPerQuestion, INTERVIEW_LIMITS.maxFollowUpsPerQuestion) &&
    move?.quickEvaluation?.sufficientEvidence === false
      ? move.followUpQuestion
      : null
  if (follow && fresh(follow))
    return {
      kind: "FOLLOW_UP",
      mainQuestionNo: current,
      questionText: follow,
      topicId: currentTopic?.id ?? null,
      isFallback: false
    }
  if (current >= Math.min(limits.maxQuestions, INTERVIEW_LIMITS.maxQuestions)) return null

  const main = (
    questionText: string,
    topicId: string | null,
    isFallback: boolean
  ): PlannedTurn => ({
    kind: "MAIN",
    mainQuestionNo: current + 1,
    questionText,
    topicId,
    isFallback
  })
  const next = remaining[0]
  if (!follow && next && move?.nextQuestion && fresh(move.nextQuestion))
    return main(move.nextQuestion, next.id, false)
  const backup = remaining.find((topic) => fresh(topic.openingQuestion))
  if (backup) return main(backup.openingQuestion, backup.id, true)
  return null
}
