import type {
  InterviewerMove,
  InterviewState,
  InterviewTurn,
  SessionDurationMinutes
} from "@mock-interview/contracts"

import type { InterviewContext, LlmPort, LlmResult } from "@/ai/ports/llm-port"
import type { UsageRecorder } from "@/ai/usage-recorder"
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
import { env } from "@/config/env"
import { ANSWER_GRACE_SECONDS, MIN_QUESTION_SECONDS } from "./domain/interview-limits"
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
  usageFor: UsageRecorder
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
  }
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
  usageFor,
  logError
}: SessionDependencies) => {
  const load = async (userId: string, sessionId: string): Promise<StoredSession> => {
    if ((await profileRepository.findByUserId(userId)) === undefined) {
      throw new ProfileRequiredError()
    }
    const stored = await repository.find(sessionId, userId)
    if (stored === undefined) throw new NotFoundError("Interview")
    const deadline = deadlineOf(stored.session)
    if (
      stored.session.status === "IN_PROGRESS" &&
      deadline &&
      stored.now.getTime() > deadline.getTime() + ANSWER_GRACE_SECONDS * 1000
    ) {
      await repository.closeExpired(userId)
      const closed = await repository.find(sessionId, userId)
      if (!closed) throw new NotFoundError("Interview")
      return closed
    }
    return stored
  }

  const reload = async (userId: string, sessionId: string) => toState(await load(userId, sessionId))

  // AI lỗi không được làm hỏng phiên: Orchestrator dùng câu dự phòng
  const propose = async (session: Session, snapshot: ContextSnapshot, turns: Turn[]) => {
    try {
      return await llm.interviewerMove(
        {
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
        },
        usageFor(session.userId, "NEXT_QUESTION", session.id)
      )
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

  const generateNext = async (userId: string, stored: StoredSession) => {
    const { session, turns, now } = stored
    const last = turns.at(-1)
    const deadline = deadlineOf(session)
    if (
      session.status !== "IN_PROGRESS" ||
      !deadline ||
      last?.status !== "ANSWERED" ||
      turns.some((turn) => turn.status === "AWAITING_ANSWER")
    )
      return toState(stored)

    const enoughTime = deadline.getTime() - now.getTime() >= MIN_QUESTION_SECONDS * 1000
    const result = enoughTime
      ? await propose(session, session.contextSnapshot as unknown as ContextSnapshot, turns)
      : undefined
    const planned = enoughTime
      ? decideNextTurn(result?.data, turns, session, session.language)
      : null
    await repository.saveNext(
      session,
      last.id,
      result?.data.quickEvaluation ?? null,
      planned ? toTurnRow(planned, last.sequenceNo + 1, result) : null
    )
    return reload(userId, session.id)
  }

  return {
    get: reload,

    async nextQuestion(userId: string, sessionId: string) {
      const stored = await load(userId, sessionId)
      if (stored.session.status === "DRAFT" || stored.session.status === "READY")
        throw new SessionInvalidStateError()
      return generateNext(userId, stored)
    },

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
      if (await repository.hasActive(userId))
        throw new ConflictError("Another interview is in progress")
      const startedToday = await repository.countStartedSince(userId, startOfLocalDay(stored.now))
      if (startedToday >= env.MAX_SESSIONS_PER_DAY) {
        throw new TooManyRequestsError(
          `You can start at most ${env.MAX_SESSIONS_PER_DAY} interviews a day`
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
      const stored = await load(userId, sessionId)
      const { session, turns } = stored
      const turn = turns.find((item) => item.id === turnId)
      if (!turn) throw new NotFoundError("Turn")
      const answerText = cleanText(rawAnswer)
      if (!answerText) throw new ValidationError([{ path: "/answerText" }])
      if (turn.status === "ANSWERED" && turn.answerText === answerText) return toState(stored)
      if (session.status !== "IN_PROGRESS" || turn.status !== "AWAITING_ANSWER")
        throw new SessionInvalidStateError()

      const saved = await repository.saveAnswer(session, turnId, answerText)
      const latest = await load(userId, sessionId)
      if (!saved) {
        if (latest.turns.some((item) => item.id === turnId && item.answerText === answerText))
          return toState(latest)
        throw new SessionInvalidStateError()
      }
      if (latest.session.version !== session.version + 1) return toState(latest)
      return generateNext(userId, latest)
    },

    async finish(userId: string, sessionId: string): Promise<InterviewState> {
      const stored = await load(userId, sessionId)
      const { session } = stored
      if (session.endedAt || session.status === "COMPLETING" || session.status === "COMPLETED")
        return toState(stored)
      if (session.status !== "IN_PROGRESS") throw new SessionInvalidStateError()
      await repository.end(session)
      return reload(userId, sessionId)
    }
  }
}
