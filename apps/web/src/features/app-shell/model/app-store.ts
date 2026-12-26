import { create } from "zustand";
import {
  InterviewLevelSchema,
  InterviewParamsSchema,
  InterviewRoleSchema,
  InterviewTypeSchema,
  LanguageSchema,
  SESSION_DURATIONS_MINUTES,
} from "@mock-interview/contracts";
import { Value } from "typebox/value";
import type { InterviewConfig, InterviewDuration, InterviewLanguage, SessionSummary } from "@/features/interview-session/domain/models";
import { defaultInterviewConfig } from "@/features/interview-session/domain/models";

export type AppLanguage = "vi" | "en";
type PersistedConfig = Pick<InterviewConfig, "role" | "level" | "type" | "language" | "duration" | "interviewId">;
const STORAGE_KEY = "interviewlab.demo-state.v1";

type AppState = {
  language: AppLanguage;
  config: InterviewConfig;
  setupStep: 0 | 1 | 2;
  sessions: SessionSummary[];
  hydrated: boolean;
  setLanguage: (language: AppLanguage) => void;
  setInterviewLanguage: (language: InterviewLanguage) => void;
  updateConfig: (patch: Partial<InterviewConfig>) => void;
  setSetupStep: (step: 0 | 1 | 2) => void;
  resetConfig: () => void;
  hydrate: () => void;
  addSession: (session: SessionSummary) => void;
  removeSession: (id: string) => void;
  clearSessions: () => void;
  clearPersonalData: () => void;
};

const persist = (state: Pick<AppState, "language" | "config" | "sessions">) => {
  if (typeof window === "undefined") return;
  const safeConfig: PersistedConfig = {
    role: state.config.role,
    level: state.config.level,
    type: state.config.type,
    language: state.config.language,
    duration: state.config.duration,
    interviewId: state.config.interviewId,
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify({
    language: state.language,
    config: safeConfig,
    sessions: state.sessions,
  }));
};

export const useAppStore = create<AppState>((set, get) => ({
  language: "vi",
  config: defaultInterviewConfig,
  setupStep: 0,
  sessions: [],
  hydrated: false,
  setLanguage: (language) => { set({ language }); persist(get()); },
  setInterviewLanguage: (language) => { set((state) => ({ config: { ...state.config, language } })); persist(get()); },
  updateConfig: (patch) => { set((state) => ({ config: { ...state.config, ...patch } })); persist(get()); },
  setSetupStep: (setupStep) => set({ setupStep }),
  resetConfig: () => { set({ config: defaultInterviewConfig, setupStep: 0 }); persist(get()); },
  hydrate: () => {
    if (typeof window === "undefined" || get().hydrated) return;
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as {
        language?: AppLanguage;
        config?: Partial<PersistedConfig>;
        sessions?: SessionSummary[];
      } | null;
      if (saved) {
        const sessions = Array.isArray(saved.sessions) ? saved.sessions.filter((session) => !session.id.startsWith("demo-")) : [];
        const savedConfig = saved.config ?? {};
        const role = Value.Check(InterviewRoleSchema, savedConfig.role) ? savedConfig.role : defaultInterviewConfig.role;
        const level = Value.Check(InterviewLevelSchema, savedConfig.level) ? savedConfig.level : defaultInterviewConfig.level;
        const type = Value.Check(InterviewTypeSchema, savedConfig.type) ? savedConfig.type : defaultInterviewConfig.type;
        const language = Value.Check(LanguageSchema, savedConfig.language) ? savedConfig.language : defaultInterviewConfig.language;
        const duration = SESSION_DURATIONS_MINUTES.includes(savedConfig.duration as InterviewDuration)
          ? (savedConfig.duration as InterviewDuration)
          : defaultInterviewConfig.duration;
        const interviewId =
          typeof savedConfig.interviewId === "string" &&
          Value.Check(InterviewParamsSchema, { id: savedConfig.interviewId })
            ? savedConfig.interviewId
            : null;
        set({
          language: saved.language === "en" ? "en" : "vi",
          config: { ...defaultInterviewConfig, role, level, type, language, duration, cv: null, jobDescription: "", interviewId },
          sessions,
        });
        if (Array.isArray(saved.sessions) && sessions.length !== saved.sessions.length) persist(get());
      }
    } catch {
      localStorage.removeItem(STORAGE_KEY);
    }
    set({ hydrated: true });
  },
  addSession: (session) => { set((state) => ({ sessions: [session, ...state.sessions.filter((item) => item.id !== session.id)] })); persist(get()); },
  removeSession: (id) => { set((state) => ({ sessions: state.sessions.filter((item) => item.id !== id) })); persist(get()); },
  clearSessions: () => { set({ sessions: [] }); persist(get()); },
  clearPersonalData: () => {
    localStorage.removeItem(STORAGE_KEY);
    set({ language: "vi", config: defaultInterviewConfig, setupStep: 0, sessions: [] });
  },
}));
