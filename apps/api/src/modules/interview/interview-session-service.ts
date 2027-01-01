import type {
  InterviewPlan,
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
import { samplePlan, isValidPlan } from "./domain/interview-plan"
import {
  selectTopics,
  decideNextTurn,
  sessionDeadline,
  startOfLocalDay
} from "./domain/orchestrator"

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
  enqueueReport: (session: Pick<Session, "id" | "version">) => void
  usageFor: UsageRecorder
  llm: Pick<LlmPort, "interviewerMove" | "planInterview">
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
  result: LlmResult<unknown> | undefined
) => ({
  sequenceNo,
  mainQuestionNo: planned.mainQuestionNo,
  kind: planned.kind,
  questionText: planned.questionText,
  questionMeta: {
    source: planned.isFallback ? "fallback" : "ai",
    topicId: planned.topicId,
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
  enqueueReport,
  logError
}: SessionDependencies) => {
  const preparedPlans = new Map<string, Promise<LlmResult<InterviewPlan> | undefined>>()
  const closeExpired = async (userId: string) => {
    const closed = await repository.closeExpired(userId)
    closed.forEach(enqueueReport)
  }
  const load = async (userId: string, sessionId: string, checkProfile = true): Promise<StoredSession> => {
    if (checkProfile && (await profileRepository.findByUserId(userId)) === undefined) {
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
      await closeExpired(userId)
      const closed = await repository.find(sessionId, userId)
      if (!closed) throw new NotFoundError("Interview")
      return closed
    }
    if (stored.session.status === "COMPLETING") enqueueReport(stored.session)
    return stored
  }

  const reload = async (userId: string, sessionId: string) => toState(await load(userId, sessionId, false))

  const contextOf = (session: Session, snapshot: ContextSnapshot) => ({
    role: session.role,
    level: session.level,
    interviewType: session.interviewType,
    language: session.language,
    durationMinutes: session.durationMinutes,
    maxQuestions: session.maxQuestions,
    candidate: snapshot.candidate,
    jd: snapshot.jd
  })

  const createPlan = async (
    session: Session,
    snapshot: ContextSnapshot
  ): Promise<LlmResult<InterviewPlan> | undefined> => {
    try {
      const result = await llm.planInterview(
        contextOf(session, snapshot),
        usageFor(session.userId, "INTERVIEW_PLAN", session.id)
      )
      if (isValidPlan(result.data, session.interviewType)) return result
    } catch {
      logError("Không tạo được kế hoạch phỏng vấn", { sessionId: session.id })
    }
    return undefined
  }

  const propose = async (
    session: Session,
    snapshot: ContextSnapshot,
    turns: Turn[],
    topics: ReturnType<typeof selectTopics>
  ) => {
    try {
      return await llm.interviewerMove(
        {
          ...contextOf(session, snapshot),
          currentTopic: topics.currentTopic,
          nextTopic: topics.remaining[0] ?? null,
          askedQuestions: turns.map((turn) => turn.questionText),
          recentTurns: turns
            .slice(-RECENT_TURNS)
            .map((turn) => ({ question: turn.questionText, answer: turn.answerText }))
        },
        usageFor(session.userId, "NEXT_QUESTION", session.id)
      )
    } catch {
      logError("Không tạo được câu hỏi", { sessionId: session.id })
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
    const plan = isValidPlan(session.interviewPlan, session.interviewType)
      ? session.interviewPlan
      : samplePlan(session.interviewType, session.language)
    const topics = selectTopics(plan, turns, session.language)
    const result = enoughTime
      ? await propose(session, session.contextSnapshot as unknown as ContextSnapshot, turns, topics)
      : undefined
    const planned = enoughTime ? decideNextTurn(result?.data, turns, session, topics) : null
    const saved = await repository.saveNext(
      session,
      last.id,
      result?.data.quickEvaluation ?? null,
      planned ? toTurnRow(planned, last.sequenceNo + 1, result) : null
    )
    if (!saved) return reload(userId, session.id)
    const nextSession = { ...session, ...saved.session }
    if (nextSession.status === "COMPLETING") enqueueReport(nextSession)
    return toState({
      ...stored,
      session: nextSession,
      turns: [
        ...turns.map((turn) => turn.id === saved.turn.id ? saved.turn : turn),
        ...(saved.nextTurn ? [saved.nextTurn] : [])
      ]
    })
  }

  return {
    get: async (userId: string, sessionId: string) => toState(await load(userId, sessionId)),

    async prewarm(userId: string, sessionId: string) {
      if (preparedPlans.has(sessionId) || preparedPlans.size >= 100) return
      const prepared = (async () => {
        try {
          const stored = await load(userId, sessionId)
          if (stored.session.status !== "READY") return undefined
          await closeExpired(userId)
          if (await repository.hasActive(userId)) return undefined
          const startedToday = await repository.countStartedSince(
            userId,
            startOfLocalDay(stored.now)
          )
          if (startedToday >= env.MAX_SESSIONS_PER_DAY) return undefined
          const snapshot = await takeSnapshot(userId, stored.session)
          return await createPlan(stored.session, snapshot)
        } catch {
          logError("Không chuẩn bị được kế hoạch phỏng vấn", { sessionId })
          return undefined
        }
      })()
      preparedPlans.set(sessionId, prepared)
      const result = await prepared
      if (!result) {
        if (preparedPlans.get(sessionId) === prepared) preparedPlans.delete(sessionId)
        return
      }
      // Completed plans are useful until start; memory stays bounded if users abandon setup.
      setTimeout(() => {
        if (preparedPlans.get(sessionId) === prepared) preparedPlans.delete(sessionId)
      }, 30 * 60_000).unref()
    },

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
      await closeExpired(userId)
      if (await repository.hasActive(userId))
        throw new ConflictError("Another interview is in progress")
      const startedToday = await repository.countStartedSince(userId, startOfLocalDay(stored.now))
      if (startedToday >= env.MAX_SESSIONS_PER_DAY) {
        throw new TooManyRequestsError(
          `You can start at most ${env.MAX_SESSIONS_PER_DAY} interviews a day`
        )
      }

      const prepared = preparedPlans.get(sessionId)
      const result = (prepared ? await prepared : undefined) ?? (await createPlan(session, snapshot))
      preparedPlans.delete(sessionId)
      const plan = result?.data ?? samplePlan(session.interviewType, session.language)
      const first = plan.topics[0]
      if (!first) throw new SessionInvalidStateError()
      const planned: PlannedTurn = {
        kind: "MAIN",
        mainQuestionNo: 1,
        questionText: first.openingQuestion,
        topicId: first.id,
        isFallback: !result
      }
      try {
        const started = await repository.start(
          session,
          snapshot,
          plan,
          toTurnRow(planned, 1, result)
        )
        if (!started) throw new SessionInvalidStateError()
        return toState({ ...stored, session: { ...session, ...started.session }, turns: [started.turn] })
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw new ConflictError("Another interview is in progress")
        }
        throw error
      }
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
      if (!saved) {
        const latest = await load(userId, sessionId, false)
        if (latest.turns.some((item) => item.id === turnId && item.answerText === answerText))
          return toState(latest)
        throw new SessionInvalidStateError()
      }
      const latest = {
        ...stored,
        session: { ...session, ...saved.session },
        turns: turns.map((item) => item.id === turnId ? saved.turn : item)
      }
      if (latest.session.status === "COMPLETING") enqueueReport(latest.session)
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
