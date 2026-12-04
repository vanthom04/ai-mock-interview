import type {
  InterviewerMove,
  InterviewState,
  InterviewTurn,
  SessionDurationMinutes
} from "@mock-interview/contracts"

import type { InterviewContext, LlmPort, LlmResult } from "@/ai/ports/llm-port"
import type { CvRepository } from "@/modules/cv/cv-repository"
import type { UserProfileRepository } from "@/modules/auth/user-profile-repository"
import type { JobDescriptionRepository } from "@/modules/job-description/job-description-repository"
import type { InterviewRepository, StoredSession } from "./interview-repository"
import type { PlannedTurn } from "./domain/orchestrator"

import { cleanText } from "@/common/clean-text"
import {
  ConflictError,
  CvParseFailedError,
  NotFoundError,
  ProfileRequiredError,
  SessionInvalidStateError,
  TooManyRequestsError,
  ValidationError
} from "@/common/errors"
import { MAX_SESSIONS_PER_DAY } from "./domain/interview-limits"
import { decideNextTurn, sessionDeadline, startOfLocalDay } from "./domain/orchestrator"

const RECENT_TURNS = 4
const UNIQUE_VIOLATION = "23505"

type Session = StoredSession["session"]
type Turn = StoredSession["turns"][number]
type ContextSnapshot = Pick<InterviewContext, "candidate" | "jd">

interface SessionDependencies {
  repository: InterviewRepository
  profileRepository: Pick<UserProfileRepository, "findByUserId">
  cvRepository: Pick<CvRepository, "findOwned">
  jobDescriptionRepository: Pick<JobDescriptionRepository, "findOwned">
  llm: Pick<LlmPort, "interviewerMove">
  logError: (message: string, details: object) => void
}

const toTurn = (turn: Turn): InterviewTurn => ({
  id: turn.id,
  sequenceNo: turn.sequenceNo,
  mainQuestionNo: turn.mainQuestionNo,
  kind: turn.kind,
  questionText: turn.questionText,
  status: turn.status,
  answerText: turn.answerText,
  askedAt: turn.askedAt.toISOString(),
  answeredAt: turn.answeredAt?.toISOString() ?? null
})

const deadlineOf = (session: Session): Date | null =>
  session.startedAt === null ? null : sessionDeadline(session.startedAt, session.durationMinutes)

const toState = ({ session, turns }: StoredSession): InterviewState => ({
  id: session.id,
  status: session.status,
  role: session.role,
  level: session.level,
  interviewType: session.interviewType,
  language: session.language,
  durationMinutes: session.durationMinutes as SessionDurationMinutes,
  maxQuestions: session.maxQuestions,
  startedAt: session.startedAt?.toISOString() ?? null,
  endsAt: deadlineOf(session)?.toISOString() ?? null,
  endedAt: session.endedAt?.toISOString() ?? null,
  endReason: session.endReason,
  turns: turns.map(toTurn)
})

// Hết giờ thì thời điểm kết thúc là hạn của phiên, không phải lúc request tới
const endNow = (session: Session, reason: "USER_STOPPED" | "QUESTION_LIMIT") => {
  const now = new Date()
  const deadline = deadlineOf(session)
  return deadline !== null && now >= deadline
    ? { endReason: "TIME_LIMIT" as const, endedAt: deadline }
    : { endReason: reason, endedAt: now }
}

const toTurnRow = (
  planned: PlannedTurn,
  sequenceNo: number,
  result: LlmResult<InterviewerMove> | undefined
) => ({
  sequenceNo,
  mainQuestionNo: planned.mainQuestionNo,
  kind: planned.kind,
  questionText: planned.questionText,
  questionMeta: {
    source: planned.isFallback ? "fallback" : "ai",
    topic: planned.topic,
    modelId: result?.modelId ?? null,
    promptVersion: result?.promptVersion ?? null
  },
  askedAt: new Date()
})

const isUniqueViolation = (error: unknown): boolean =>
  error instanceof Error &&
  typeof error.cause === "object" &&
  error.cause !== null &&
  "code" in error.cause &&
  error.cause.code === UNIQUE_VIOLATION

export const createInterviewSessionService = ({
  repository,
  profileRepository,
  cvRepository,
  jobDescriptionRepository,
  llm,
  logError
}: SessionDependencies) => {
  const load = async (userId: string, sessionId: string): Promise<StoredSession> => {
    if ((await profileRepository.findByUserId(userId)) === undefined) {
      throw new ProfileRequiredError()
    }
    const stored = await repository.find(sessionId, userId)
    if (stored === undefined) throw new NotFoundError("Interview")
    return stored
  }

  const reload = async (userId: string, sessionId: string) => toState(await load(userId, sessionId))

  // AI lỗi không được làm hỏng phiên: Orchestrator dùng câu dự phòng
  const propose = async (session: Session, snapshot: ContextSnapshot, turns: Turn[]) => {
    try {
      return await llm.interviewerMove({
        role: session.role,
        level: session.level,
        interviewType: session.interviewType,
        language: session.language,
        candidate: snapshot.candidate,
        jd: snapshot.jd,
        askedQuestions: turns.map((turn) => turn.questionText),
        recentTurns: turns
          .slice(-RECENT_TURNS)
          .map((turn) => ({ question: turn.questionText, answer: turn.answerText }))
      })
    } catch (error) {
      logError("Interviewer AI failed", { sessionId: session.id, err: error })
      return undefined
    }
  }

  const takeSnapshot = async (userId: string, session: Session): Promise<ContextSnapshot> => {
    const cv =
      session.cvId === null ? undefined : await cvRepository.findOwned(session.cvId, userId)
    if (cv === undefined) throw new SessionInvalidStateError("The CV of this interview was deleted")
    if (cv.parseStatus === "FAILED") throw new CvParseFailedError()
    if (cv.parseStatus !== "READY" || cv.profile === null) {
      throw new SessionInvalidStateError("CV is still being processed")
    }

    const jd =
      session.jdId === null
        ? undefined
        : await jobDescriptionRepository.findOwned(session.jdId, userId)
    return { candidate: cv.profile, jd: jd?.summary ?? null }
  }

  return {
    get: reload,

    async start(userId: string, sessionId: string): Promise<InterviewState> {
      const stored = await load(userId, sessionId)
      const { session } = stored
      // Bấm start hai lần thì trả phiên đang chạy
      if (session.status === "IN_PROGRESS") return toState(stored)
      if (session.status !== "DRAFT" && session.status !== "READY") {
        throw new SessionInvalidStateError()
      }

      const snapshot = await takeSnapshot(userId, session)
      await repository.closeExpired(userId)
      const startedToday = await repository.countStartedSince(userId, startOfLocalDay(new Date()))
      if (startedToday >= MAX_SESSIONS_PER_DAY) {
        throw new TooManyRequestsError(
          `You can start at most ${MAX_SESSIONS_PER_DAY} interviews a day`
        )
      }

      const result = await propose(session, snapshot, [])
      const planned = decideNextTurn(result?.data, [], session, session.language)
      if (planned === null) throw new SessionInvalidStateError()

      try {
        const started = await repository.start(session, snapshot, toTurnRow(planned, 1, result))
        if (!started) throw new SessionInvalidStateError()
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw new ConflictError("Another interview is in progress")
        }
        throw error
      }
      return reload(userId, sessionId)
    },

    async answer(
      userId: string,
      sessionId: string,
      turnId: string,
      rawAnswer: string
    ): Promise<InterviewState> {
      const { session, turns } = await load(userId, sessionId)
      if (session.status !== "IN_PROGRESS") throw new SessionInvalidStateError()
      const turn = turns.find((item) => item.id === turnId)
      if (turn === undefined) throw new NotFoundError("Turn")
      if (turn.status !== "AWAITING_ANSWER") {
        throw new SessionInvalidStateError("This question was already answered")
      }
      const answerText = cleanText(rawAnswer)
      if (answerText === "") throw new ValidationError([{ path: "/answerText" }])

      const deadline = deadlineOf(session)
      const expired = deadline !== null && new Date() >= deadline
      const answered = turns.map((item) => (item.id === turnId ? { ...item, answerText } : item))
      const result = expired
        ? undefined
        : // contextSnapshot do chính hệ thống ghi khi start
          await propose(session, session.contextSnapshot as unknown as ContextSnapshot, answered)
      const planned = expired
        ? null
        : decideNextTurn(result?.data, turns, session, session.language)

      const saved = await repository.saveAnswer(
        session,
        {
          turnId,
          answerText,
          quickEvaluation: result?.data.quickEvaluation ?? null,
          nextAction:
            planned === null ? "END" : planned.kind === "FOLLOW_UP" ? "FOLLOW_UP" : "NEXT_TOPIC"
        },
        planned === null
          ? { end: endNow(session, "QUESTION_LIMIT") }
          : { next: toTurnRow(planned, turns.length + 1, result) }
      )
      if (!saved) throw new SessionInvalidStateError("The interview changed, reload and retry")
      return reload(userId, sessionId)
    },

    async finish(userId: string, sessionId: string): Promise<InterviewState> {
      const stored = await load(userId, sessionId)
      const { session } = stored
      if (session.status === "COMPLETING" || session.status === "COMPLETED") return toState(stored)
      if (session.status !== "IN_PROGRESS") throw new SessionInvalidStateError()

      if (!(await repository.end(session, endNow(session, "USER_STOPPED")))) {
        throw new SessionInvalidStateError("The interview changed, reload and retry")
      }
      return reload(userId, sessionId)
    }
  }
}
