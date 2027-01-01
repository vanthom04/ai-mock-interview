import {
  INTERVIEW_LEVELS,
  INTERVIEW_ROLES,
  INTERVIEW_TYPES,
  LANGUAGES,
  SESSION_DURATIONS_MINUTES,
  type CvListItem,
  type InterviewLevel,
  type InterviewRole,
  type InterviewState,
  type InterviewType,
  type Language,
  type SessionDurationMinutes,
} from "@mock-interview/contracts";

export const interviewRoles = INTERVIEW_ROLES;
export const experienceLevels = INTERVIEW_LEVELS;
export const interviewTypes = INTERVIEW_TYPES;
export const interviewLanguages = LANGUAGES;
export const interviewDurations = SESSION_DURATIONS_MINUTES;

export type { InterviewRole, InterviewType };
export type ExperienceLevel = InterviewLevel;
export type InterviewLanguage = Language;
export type InterviewDuration = SessionDurationMinutes;
export type CvDocument = CvListItem;
export type SessionStatus = "completed" | "interrupted";
export type Speaker = "ai" | "user";

export const ROLE_LABELS: Record<InterviewRole, string> = {
  BACKEND: "Backend",
  FRONTEND: "Frontend",
  FULLSTACK: "Fullstack",
};

export function formatRoleLabel(role: string): string {
  return role in ROLE_LABELS ? ROLE_LABELS[role as InterviewRole] : role;
}

export type InterviewConfig = {
  cv: CvDocument | null;
  role: InterviewRole;
  jobDescription: string;
  level: ExperienceLevel;
  type: InterviewType;
  language: InterviewLanguage;
  duration: InterviewDuration;
  interviewId: string | null;
};

export type ConversationTurn = {
  id: string;
  speaker: Speaker;
  text: string;
  createdAt: string;
};

export type InterviewPhase =
  | "idle"
  | "aiSpeaking"
  | "awaitingUser"
  | "userSpeaking"
  | "committing"
  | "aiThinking"
  | "transitionOut"
  | "paused"
  | "ended";

export type InterviewSession = {
  id: string;
  config: InterviewConfig;
  serverState: InterviewState;
  startedAt: string | null;
  endsAt: string | null;
  elapsedSeconds: number;
  phase: InterviewPhase;
  activeTurnId: string | null;
  currentQuestion: string;
  turns: ConversationTurn[];
  partialAnswer: string;
  transcriptOpen: boolean;
  micEnabled: boolean;
  audioEnabled: boolean;
  error: "microphone" | "connection" | "playback" | null;
  errorMessage: string | null;
};

export type SessionSummary = {
  id: string;
  role: string;
  createdAt: string;
  durationMinutes: number;
  status: SessionStatus;
  config: Omit<InterviewConfig, "cv" | "jobDescription"> & { cv: CvDocument | null; jobDescription: string };
  turnCount: number;
  mock: true;
};

export const defaultInterviewConfig: InterviewConfig = {
  cv: null,
  role: "BACKEND",
  jobDescription: "",
  level: "JUNIOR",
  type: "MIXED",
  language: "vi",
  duration: 30,
  interviewId: null,
};

export function mapServerTurns(state: InterviewState): ConversationTurn[] {
  const turns: ConversationTurn[] = [];
  for (const turn of state.turns) {
    turns.push({
      id: `${turn.id}-q`,
      speaker: "ai",
      text: turn.questionText,
      createdAt: turn.askedAt,
    });
    if (turn.answerText !== null) {
      turns.push({
        id: `${turn.id}-a`,
        speaker: "user",
        text: turn.answerText,
        createdAt: turn.answeredAt ?? turn.askedAt,
      });
    }
  }
  return turns;
}

export function computeElapsedSeconds(startedAt: string | null, endedAt: string | null, nowMs = Date.now()): number {
  if (!startedAt) return 0;
  const startMs = Date.parse(startedAt);
  if (Number.isNaN(startMs)) return 0;
  const endMs = endedAt ? Date.parse(endedAt) : nowMs;
  if (Number.isNaN(endMs)) return 0;
  return Math.max(0, Math.floor((endMs - startMs) / 1000));
}

export function computeRemainingSeconds(endsAt: string | null, durationMinutes: number, nowMs = Date.now()): number {
  if (!endsAt) return durationMinutes * 60;
  const endMs = Date.parse(endsAt);
  if (Number.isNaN(endMs)) return durationMinutes * 60;
  return Math.max(0, Math.ceil((endMs - nowMs) / 1000));
}
