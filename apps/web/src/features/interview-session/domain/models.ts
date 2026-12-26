import {
  INTERVIEW_LEVELS,
  INTERVIEW_ROLES,
  INTERVIEW_TYPES,
  LANGUAGES,
  SESSION_DURATIONS_MINUTES,
  type CvListItem,
  type InterviewLevel,
  type InterviewRole,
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
  startedAt: string;
  elapsedSeconds: number;
  phase: InterviewPhase;
  questionIndex: number;
  currentQuestion: string;
  turns: ConversationTurn[];
  partialAnswer: string;
  transcriptOpen: boolean;
  micEnabled: boolean;
  audioEnabled: boolean;
  error: "microphone" | "connection" | "playback" | null;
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

export const mockQuestions = (role: string, language: InterviewLanguage) => {
  const roleLabel = formatRoleLabel(role);
  if (language === "vi") {
    return [
      `Hãy giới thiệu ngắn gọn về kinh nghiệm của bạn và điều gì khiến bạn phù hợp với vị trí ${roleLabel}?`,
      "Hãy kể về một tình huống công việc khó khăn gần đây. Bạn đã xử lý và đạt kết quả như thế nào?",
      "Khi có nhiều ưu tiên cùng lúc, bạn quyết định việc nào cần làm trước ra sao?",
      "Bạn đã nhận phản hồi khó nghe nào và đã áp dụng nó vào công việc thế nào?",
      "Nếu nhận vị trí này, kỹ năng nào bạn muốn phát triển nhất trong sáu tháng đầu?",
    ];
  }
  return [
    `Could you briefly introduce your experience and explain what makes you a good fit for ${roleLabel}?`,
    "Tell me about a challenging situation at work. How did you handle it, and what was the outcome?",
    "How do you decide what to work on first when several priorities compete?",
    "What difficult feedback have you received, and how did you apply it?",
    "Which skill would you most like to develop in your first six months in this role?",
  ];
};
