export const experienceLevels = ["fresher", "junior", "mid", "senior"] as const;
export const interviewTypes = ["professional", "behavioral", "comprehensive"] as const;
export const interviewLanguages = ["vi", "en"] as const;
export const interviewDurations = [15, 30, 45] as const;

export type ExperienceLevel = (typeof experienceLevels)[number];
export type InterviewType = (typeof interviewTypes)[number];
export type InterviewLanguage = (typeof interviewLanguages)[number];
export type InterviewDuration = (typeof interviewDurations)[number];
export type CvStatus = "idle" | "validating" | "processing" | "ready" | "error";
export type SessionStatus = "completed" | "interrupted";
export type Speaker = "ai" | "user";

export type CvDocument = {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  status: Extract<CvStatus, "ready">;
};

export type InterviewConfig = {
  cv: CvDocument | null;
  role: string;
  jobDescription: string;
  level: ExperienceLevel;
  type: InterviewType;
  language: InterviewLanguage;
  duration: InterviewDuration;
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
  role: "",
  jobDescription: "",
  level: "junior",
  type: "comprehensive",
  language: "vi",
  duration: 30,
};

export const mockQuestions = (role: string, language: InterviewLanguage) => {
  if (language === "vi") {
    return [
      `Hãy giới thiệu ngắn gọn về kinh nghiệm của bạn và điều gì khiến bạn phù hợp với vị trí ${role}?`,
      "Hãy kể về một tình huống công việc khó khăn gần đây. Bạn đã xử lý và đạt kết quả như thế nào?",
      "Khi có nhiều ưu tiên cùng lúc, bạn quyết định việc nào cần làm trước ra sao?",
      "Bạn đã nhận phản hồi khó nghe nào và đã áp dụng nó vào công việc thế nào?",
      "Nếu nhận vị trí này, kỹ năng nào bạn muốn phát triển nhất trong sáu tháng đầu?",
    ];
  }
  return [
    `Could you briefly introduce your experience and explain what makes you a good fit for ${role}?`,
    "Tell me about a challenging situation at work. How did you handle it, and what was the outcome?",
    "How do you decide what to work on first when several priorities compete?",
    "What difficult feedback have you received, and how did you apply it?",
    "Which skill would you most like to develop in your first six months in this role?",
  ];
};
