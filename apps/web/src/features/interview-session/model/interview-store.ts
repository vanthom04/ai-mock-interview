import { create } from "zustand";
import type { InterviewConfig, InterviewSession, SessionSummary } from "../domain/models";
import { mockQuestions } from "../domain/models";

type InterviewState = {
  session: InterviewSession | null;
  start: (config: InterviewConfig, sessionId: string) => void;
  setPhase: (phase: InterviewSession["phase"], error?: InterviewSession["error"]) => void;
  setPartialAnswer: (text: string) => void;
  commitAnswer: (text: string) => boolean;
  advanceQuestion: () => void;
  setTranscriptOpen: (open: boolean) => void;
  setMicEnabled: (enabled: boolean) => void;
  setAudioEnabled: (enabled: boolean) => void;
  tick: () => void;
  finish: (status: SessionSummary["status"]) => SessionSummary | null;
  clear: () => void;
};

export const useInterviewStore = create<InterviewState>((set, get) => ({
  session: null,
  start: (config, sessionId) => {
    const question = mockQuestions(config.role, config.language)[0];
    set({ session: {
      id: sessionId,
      config,
      startedAt: new Date().toISOString(),
      elapsedSeconds: 0,
      phase: "aiSpeaking",
      questionIndex: 0,
      currentQuestion: question,
      turns: [{ id: `${sessionId}-q-0`, speaker: "ai", text: question, createdAt: new Date().toISOString() }],
      partialAnswer: "",
      transcriptOpen: false,
      micEnabled: false,
      audioEnabled: true,
      error: null,
    } });
  },
  setPhase: (phase, error = null) => set((state) => state.session ? ({ session: { ...state.session, phase, error } }) : state),
  setPartialAnswer: (text) => set((state) => state.session ? ({ session: { ...state.session, partialAnswer: text } }) : state),
  commitAnswer: (text) => {
    const session = get().session;
    if (!session || session.phase !== "userSpeaking" || !text.trim()) return false;
    set({ session: {
      ...session,
      phase: "committing",
      partialAnswer: text.trim(),
      turns: [...session.turns, { id: `${session.id}-a-${session.questionIndex}-${Date.now()}`, speaker: "user", text: text.trim(), createdAt: new Date().toISOString() }],
    } });
    return true;
  },
  advanceQuestion: () => {
    const session = get().session;
    if (!session) return;
    const questions = mockQuestions(session.config.role, session.config.language);
    const index = (session.questionIndex + 1) % questions.length;
    const question = questions[index];
    set({ session: {
      ...session,
      phase: "aiSpeaking",
      questionIndex: index,
      currentQuestion: question,
      partialAnswer: "",
      error: null,
      turns: [...session.turns, { id: `${session.id}-q-${index}-${Date.now()}`, speaker: "ai", text: question, createdAt: new Date().toISOString() }],
    } });
  },
  setTranscriptOpen: (transcriptOpen) => set((state) => state.session ? ({ session: { ...state.session, transcriptOpen } }) : state),
  setMicEnabled: (micEnabled) => set((state) => state.session ? ({ session: { ...state.session, micEnabled } }) : state),
  setAudioEnabled: (audioEnabled) => set((state) => state.session ? ({ session: { ...state.session, audioEnabled } }) : state),
  tick: () => set((state) => state.session && state.session.phase !== "ended" ? ({ session: { ...state.session, elapsedSeconds: state.session.elapsedSeconds + 1 } }) : state),
  finish: (status) => {
    const session = get().session;
    if (!session) return null;
    const summary: SessionSummary = {
      id: session.id,
      role: session.config.role,
      createdAt: session.startedAt,
      durationMinutes: Math.max(1, Math.round(session.elapsedSeconds / 60)),
      status,
      config: { ...session.config, cv: session.config.cv ? { ...session.config.cv } : null, jobDescription: "" },
      turnCount: session.turns.length,
      mock: true,
    };
    set({ session: { ...session, phase: "ended", transcriptOpen: false } });
    return summary;
  },
  clear: () => set({ session: null }),
}));
