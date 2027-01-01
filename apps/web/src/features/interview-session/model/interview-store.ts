import { create } from "zustand";
import type { InterviewState as ServerInterviewState } from "@mock-interview/contracts";
import {
  computeElapsedSeconds,
  mapServerTurns,
  type InterviewConfig,
  type InterviewPhase,
  type InterviewSession,
  type SessionSummary,
} from "../domain/models";
import { pendingTurn } from "../services/interview-api";

const TERMINAL_STATUSES = new Set(["COMPLETING", "COMPLETED", "FAILED", "CANCELLED"]);

function derivePhase(state: ServerInterviewState): InterviewPhase {
  if (TERMINAL_STATUSES.has(state.status)) return "ended";
  if (state.status === "IN_PROGRESS") {
    return pendingTurn(state) ? "awaitingUser" : "paused";
  }
  return "idle";
}

function buildConfigFromServer(state: ServerInterviewState, previous?: InterviewConfig): InterviewConfig {
  return {
    cv: previous?.cv ?? null,
    jobDescription: previous?.jobDescription ?? "",
    role: state.role,
    level: state.level,
    type: state.interviewType,
    language: state.language,
    duration: state.durationMinutes,
    interviewId: state.id,
  };
}

type InterviewStoreState = {
  session: InterviewSession | null;
  syncFromServer: (state: ServerInterviewState, options?: { keepDraft?: boolean; nowMs?: number }) => void;
  setPhase: (phase: InterviewPhase, error?: InterviewSession["error"], errorMessage?: string | null) => void;
  setPartialAnswer: (text: string) => void;
  setTranscriptOpen: (open: boolean) => void;
  setMicEnabled: (enabled: boolean) => void;
  setAudioEnabled: (enabled: boolean) => void;
  toSummary: (status: SessionSummary["status"]) => SessionSummary | null;
  clear: () => void;
};

export const useInterviewStore = create<InterviewStoreState>((set, get) => ({
  session: null,
  syncFromServer: (serverState, options) => {
    const previous = get().session?.id === serverState.id ? get().session : null;
    const activeTurn = pendingTurn(serverState);
    const sameTurn = previous !== null && previous.activeTurnId === (activeTurn?.id ?? null);
    const keepDraft = options?.keepDraft === true && sameTurn;
    const currentQuestion = activeTurn?.questionText ?? serverState.turns.at(-1)?.questionText ?? "";
    const phase = derivePhase(serverState);

    set({
      session: {
        id: serverState.id,
        config: buildConfigFromServer(serverState, previous?.config),
        serverState,
        startedAt: serverState.startedAt,
        endsAt: serverState.endsAt,
        elapsedSeconds: computeElapsedSeconds(serverState.startedAt, serverState.endedAt, options?.nowMs),
        phase,
        activeTurnId: activeTurn?.id ?? null,
        currentQuestion,
        turns: mapServerTurns(serverState),
        partialAnswer: keepDraft ? previous.partialAnswer : "",
        transcriptOpen: previous?.transcriptOpen ?? false,
        micEnabled: phase === "ended" ? false : (previous?.micEnabled ?? false),
        audioEnabled: previous?.audioEnabled ?? true,
        error: null,
        errorMessage: null,
      },
    });
  },
  setPhase: (phase, error = null, errorMessage = null) =>
    set((state) => (state.session ? { session: { ...state.session, phase, error, errorMessage } } : state)),
  setPartialAnswer: (text) =>
    set((state) => {
      if (!state.session || state.session.partialAnswer === text) return state;
      return { session: { ...state.session, partialAnswer: text } };
    }),
  setTranscriptOpen: (transcriptOpen) =>
    set((state) => (state.session ? { session: { ...state.session, transcriptOpen } } : state)),
  setMicEnabled: (micEnabled) =>
    set((state) => (state.session ? { session: { ...state.session, micEnabled } } : state)),
  setAudioEnabled: (audioEnabled) =>
    set((state) => (state.session ? { session: { ...state.session, audioEnabled } } : state)),
  toSummary: (status) => {
    const session = get().session;
    if (!session) return null;
    const elapsed = computeElapsedSeconds(session.startedAt, session.serverState.endedAt);
    return {
      id: session.id,
      role: session.config.role,
      createdAt: session.startedAt ?? new Date().toISOString(),
      durationMinutes: Math.max(1, Math.round(elapsed / 60)),
      status,
      config: { ...session.config, cv: null, jobDescription: "" },
      turnCount: session.turns.length,
      mock: true,
    };
  },
  clear: () => set({ session: null }),
}));
