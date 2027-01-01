"use client";

import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ChangeEvent, type FormEvent } from "react";
import {
  Activity,
  ArrowLeft,
  ArrowUp,
  AudioLines,
  Check,
  ChevronDown,
  ChevronUp,
  Clock3,
  LoaderCircle,
  Mic,
  MicOff,
  MoreHorizontal,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type { InterviewState as ServerInterviewState } from "@mock-interview/contracts";
import { browserAudioService } from "@/features/device-check/services/browser-audio-service";
import { useAppStore } from "@/features/app-shell/model/app-store";
import { useAuthStore } from "@/features/auth/model/auth-store";
import { useInterviewStore } from "@/features/interview-session/model/interview-store";
import {
  answerTurn,
  finishInterview,
  pendingTurn,
  restoreInterview,
  startInterview,
} from "@/features/interview-session/services/interview-api";
import {
  computeElapsedSeconds,
  computeRemainingSeconds,
  formatRoleLabel,
  type ConversationTurn,
  type InterviewPhase,
} from "@/features/interview-session/domain/models";
import { ApiError } from "@/shared/api/api-client";
import { TranscriptionController, type TranscriptionSnapshot } from "../model/transcription-controller";
import { useTranscription } from "../hooks/use-transcription";
import { WebSpeechTranscriptionProvider } from "../services/web-speech-transcription-provider";
import { combineTranscript } from "../services/transcription-provider";
import { useCopy } from "@/shared/i18n/use-copy";
import { Brand } from "@/shared/components/brand";
import { Button, ButtonLink } from "@/shared/ui/button";
import { Panel } from "@/shared/ui/panel";

const phaseTranslation: Record<InterviewPhase, Parameters<ReturnType<typeof useCopy>>[0]> = {
  idle: "phaseIdle",
  aiSpeaking: "phaseAi",
  awaitingUser: "phaseYourTurn",
  userSpeaking: "phaseListening",
  committing: "phaseCommitting",
  aiThinking: "phaseThinking",
  transitionOut: "phaseTransition",
  paused: "phasePaused",
  ended: "phaseEnded",
};
const EMPTY_TURNS: ConversationTurn[] = [];
const GRACE_PERIOD_RELOAD_MS = 30_500;

type LoadErrorKind = "notFound" | "conflict" | "dailyLimit" | "draft" | "generic";

export function InterviewRoom() {
  const params = useParams<{ id: string }>();
  const sessionId = params.id;
  const router = useRouter();
  const pathname = usePathname();
  const t = useCopy();
  const authHydrated = useAuthStore((state) => state.hydrated);
  const authUser = useAuthStore((state) => state.user);
  const session = useInterviewStore((state) => (state.session?.id === sessionId ? state.session : null));
  const [transcription] = useState(() => new TranscriptionController(new WebSpeechTranscriptionProvider()));

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<LoadErrorKind | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [finishing, setFinishing] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [exitIntent, setExitIntent] = useState<"end" | "leave" | null>(null);
  const exitDialogOpen = exitIntent !== null;
  const [expandedQuestion, setExpandedQuestion] = useState(false);
  const [focusNotice, setFocusNotice] = useState(false);

  const answerFormRef = useRef<HTMLFormElement>(null);
  const endDialogRef = useRef<HTMLElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const requestAbortRef = useRef<AbortController | null>(null);
  const submittingRef = useRef(false);
  const liveDraftRef = useRef("");
  const timeoutHandledEndsAtRef = useRef<string | null>(null);

  const hasSession = Boolean(session);
  const drawerOpen = session?.transcriptOpen ?? false;
  const setPhase = useInterviewStore((state) => state.setPhase);
  const setPartialAnswer = useInterviewStore((state) => state.setPartialAnswer);
  const toggleTranscript = useInterviewStore((state) => state.setTranscriptOpen);
  const turns = session?.turns ?? EMPTY_TURNS;
  const currentQuestion = session?.currentQuestion ?? "";
  const lastQuestionIndex = turns.findLastIndex((turn) => turn.speaker === "ai");
  const currentAnswer = turns.slice(lastQuestionIndex + 1).find((turn) => turn.speaker === "user");
  const isSpeaking = session?.phase === "userSpeaking";
  const isSubmitting = session?.phase === "committing" || session?.phase === "aiThinking";
  const isServerInProgress = session?.serverState.status === "IN_PROGRESS";
  const needsQuestionRecovery = Boolean(
    session &&
      session.serverState.status === "IN_PROGRESS" &&
      !session.activeTurnId &&
      session.serverState.turns.at(-1)?.status === "ANSWERED",
  );

  const openExitDialog = useCallback((intent: "end" | "leave") => {
    restoreFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setExitIntent(intent);
  }, []);
  const openEndDialog = useCallback(() => openExitDialog("end"), [openExitDialog]);
  const openLeaveDialog = useCallback(() => openExitDialog("leave"), [openExitDialog]);

  const closeMic = useCallback(async () => {
    await Promise.all([transcription.stop(), browserAudioService.stop()]);
    useInterviewStore.getState().setMicEnabled(false);
  }, [transcription]);

  const handleServerState = useCallback(
    (state: ServerInterviewState, options?: { keepDraft?: boolean }) => {
      useInterviewStore.getState().syncFromServer(state, { ...options, nowMs: Date.now() });
      setNowMs(Date.now());
      if (state.status === "COMPLETING" || state.status === "COMPLETED") {
        const summary = useInterviewStore.getState().toSummary("completed");
        if (summary) useAppStore.getState().addSession(summary);
        void closeMic();
        router.replace(`/app/interviews/${sessionId}/completed`);
      }
    },
    [closeMic, router, sessionId],
  );

  // Tải / bắt đầu / khôi phục phiên thật từ server sau khi đăng nhập đã khôi phục.
  useEffect(() => {
    if (!authHydrated || !authUser) return;
    const controller = new AbortController();
    let active = true;

    async function loadSession() {
      setLoading(true);
      setLoadError(null);
      try {
        let state = await restoreInterview(sessionId, controller.signal);
        if (!active || controller.signal.aborted) return;

        if (state.status === "READY") {
          state = await startInterview(sessionId, controller.signal);
          if (!active || controller.signal.aborted) return;
        }

        if (state.status === "DRAFT") {
          useInterviewStore.getState().syncFromServer(state);
          setLoadError("draft");
          return;
        }

        handleServerState(state);
      } catch (error) {
        if (!active || controller.signal.aborted) return;
        if (error instanceof ApiError) {
          if (error.status === 404 || error.status === 422) {
            useInterviewStore.getState().clear();
            setLoadError("notFound");
          } else if (error.status === 409) {
            setLoadError("conflict");
          } else if (error.status === 429) {
            setLoadError("dailyLimit");
          } else {
            setLoadError("generic");
          }
        } else {
          setLoadError("generic");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadSession();
    return () => {
      active = false;
      controller.abort();
    };
  }, [authHydrated, authUser, handleServerState, reloadNonce, sessionId]);

  // Đồng hồ thật dựa trên `endsAt` và `startedAt` từ server.
  useEffect(() => {
    if (!isServerInProgress) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, [isServerInProgress, sessionId]);

  useEffect(() => {
    if (!hasSession) return;
    const handlePop = () => {
      window.history.pushState({ interviewGuard: true }, "", pathname);
      openLeaveDialog();
    };
    window.history.pushState({ interviewGuard: true }, "", pathname);
    window.addEventListener("popstate", handlePop);
    const preventClose = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", preventClose);
    return () => {
      window.removeEventListener("popstate", handlePop);
      window.removeEventListener("beforeunload", preventClose);
    };
  }, [sessionId, pathname, hasSession, openLeaveDialog]);

  useEffect(() => {
    if (!drawerOpen || exitDialogOpen) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") useInterviewStore.getState().setTranscriptOpen(false);
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [exitDialogOpen, drawerOpen]);

  useEffect(() => {
    if (!exitDialogOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const dialog = endDialogRef.current;
    const focusable = dialog?.querySelectorAll<HTMLElement>(
      'button:not([disabled]), a[href], input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );
    focusable?.[0]?.focus();

    function handleDialogKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setExitIntent(null);
        return;
      }
      if (event.key !== "Tab" || !focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    window.addEventListener("keydown", handleDialogKey);
    return () => {
      window.removeEventListener("keydown", handleDialogKey);
      document.body.style.overflow = previousOverflow;
      if (restoreFocusRef.current?.isConnected) restoreFocusRef.current.focus();
      restoreFocusRef.current = null;
    };
  }, [exitDialogOpen]);

  useEffect(
    () => () => {
      requestAbortRef.current?.abort();
      void transcription.dispose();
      void browserAudioService.stop();
    },
    [transcription],
  );

  const openMic = useCallback(async () => {
    try {
      if (!browserAudioService.active) await browserAudioService.start();
      const current = useInterviewStore.getState().session;
      if (
        !current ||
        current.id !== sessionId ||
        current.phase === "ended" ||
        current.phase === "committing" ||
        current.phase === "aiThinking" ||
        current.phase === "transitionOut" ||
        current.phase === "aiSpeaking"
      ) {
        await browserAudioService.stop();
        return;
      }
      if (current.phase === "userSpeaking") await transcription.start(current.config.language);
      useInterviewStore.getState().setMicEnabled(true);
      useInterviewStore.getState().setPhase(useInterviewStore.getState().session?.phase ?? "awaitingUser");
      setFocusNotice(false);
    } catch {
      await transcription.stop();
      useInterviewStore.getState().setMicEnabled(false);
      useInterviewStore.getState().setPhase(useInterviewStore.getState().session?.phase ?? "awaitingUser", "microphone");
      setFocusNotice(true);
    }
  }, [sessionId, transcription]);

  const stopMicForManualInput = useCallback(async () => {
    if (useInterviewStore.getState().session?.micEnabled) await closeMic();
    else await transcription.stop();
  }, [closeMic, transcription]);

  const retryTranscription = useCallback(async () => {
    const current = useInterviewStore.getState().session;
    if (!current || current.id !== sessionId || current.phase !== "userSpeaking") return;
    if (!current.micEnabled) await openMic();
    else await transcription.start(current.config.language);
  }, [openMic, sessionId, transcription]);

  function setDrawerOpen(value: boolean | ((current: boolean) => boolean)) {
    const current = useInterviewStore.getState().session?.transcriptOpen ?? false;
    toggleTranscript(typeof value === "function" ? value(current) : value);
  }

  async function beginAnswer() {
    const current = useInterviewStore.getState().session;
    if (!current || !current.activeTurnId || submittingRef.current) return;
    if (!current.partialAnswer) {
      transcription.resetTranscript();
      liveDraftRef.current = "";
    }
    setPhase("userSpeaking");
    setFocusNotice(false);
    await openMic();
  }

  const submitAnswer = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      const current = useInterviewStore.getState().session;
      if (!trimmed || !current || !current.activeTurnId || submittingRef.current) return;

      submittingRef.current = true;
      liveDraftRef.current = trimmed;
      setPartialAnswer(trimmed);
      setPhase("aiThinking");
      await closeMic();

      const controller = new AbortController();
      requestAbortRef.current?.abort();
      requestAbortRef.current = controller;

      try {
        const nextState = await answerTurn(sessionId, current.activeTurnId, trimmed, controller.signal);
        if (controller.signal.aborted) return;
        transcription.resetTranscript();
        liveDraftRef.current = "";
        handleServerState(nextState);
      } catch (error) {
        if (controller.signal.aborted) return;
        // Mất kết nối hoặc 409 SESSION_INVALID_STATE: đồng bộ lại trạng thái server trước khi cho gửi lại.
        const isStateMismatch =
          error instanceof ApiError && error.status === 409 && error.code === "SESSION_INVALID_STATE";
        if (isStateMismatch || !(error instanceof ApiError)) {
          try {
            const restored = await restoreInterview(sessionId, controller.signal);
            if (controller.signal.aborted) return;
            const sameTurn = pendingTurn(restored)?.id === current.activeTurnId;
            handleServerState(restored, { keepDraft: sameTurn });
            if (sameTurn) {
              setPhase(
                "userSpeaking",
                "connection",
                isStateMismatch ? t("roomSessionConflict") : t("roomSubmitFailed"),
              );
            } else {
              transcription.resetTranscript();
              liveDraftRef.current = "";
            }
            return;
          } catch {
            /* Fall through to preserve draft and show retryable error. */
          }
        }
        setPhase(
          "userSpeaking",
          "connection",
          error instanceof Error ? error.message : t("roomSubmitFailed"),
        );
      } finally {
        submittingRef.current = false;
      }
    },
    [closeMic, handleServerState, sessionId, setPartialAnswer, setPhase, t, transcription],
  );

  // Hết giờ theo `endsAt`: tự gửi 1 lần nếu có bản nháp và lượt chờ; nếu trống thì tải lại sau 30s gia hạn.
  const endsAt = session?.endsAt ?? null;
  const remaining = session ? computeRemainingSeconds(endsAt, session.config.duration, nowMs) : 0;
  useEffect(() => {
    if (!isServerInProgress || !endsAt || remaining > 0) return;
    if (timeoutHandledEndsAtRef.current === endsAt) return;
    timeoutHandledEndsAtRef.current = endsAt;

    const current = useInterviewStore.getState().session;
    const draft = (liveDraftRef.current || transcription.getTranscript() || current?.partialAnswer || "").trim();
    if (draft && current?.activeTurnId && !submittingRef.current) {
      void submitAnswer(draft);
      return;
    }

    const endsAtMs = Date.parse(endsAt);
    const waitMs = Number.isNaN(endsAtMs) ? GRACE_PERIOD_RELOAD_MS : Math.max(1_000, endsAtMs + GRACE_PERIOD_RELOAD_MS - Date.now());
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void restoreInterview(sessionId, controller.signal)
        .then((state) => {
          if (!controller.signal.aborted) handleServerState(state);
        })
        .catch(() => {
          /* User can still manually retry or finish. */
        });
    }, waitMs);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [endsAt, handleServerState, isServerInProgress, remaining, sessionId, submitAnswer, transcription]);

  async function retryRecoverQuestion() {
    if (recovering) return;
    setRecovering(true);
    const controller = new AbortController();
    requestAbortRef.current?.abort();
    requestAbortRef.current = controller;
    try {
      const state = await restoreInterview(sessionId, controller.signal);
      if (!controller.signal.aborted) handleServerState(state);
    } catch (error) {
      if (!controller.signal.aborted) {
        setPhase("paused", "connection", error instanceof Error ? error.message : t("errorConnection"));
      }
    } finally {
      setRecovering(false);
    }
  }

  async function toggleMic() {
    const current = useInterviewStore.getState().session;
    if (current?.micEnabled) await closeMic();
    else await openMic();
  }

  async function finish(status: "completed" | "interrupted") {
    if (!session || finishing) return;
    if (status === "interrupted") {
      // Rời phòng không gọi /finish để không ghi nhầm USER_STOPPED; người dùng có thể mở lại URL để tiếp tục.
      const summary = useInterviewStore.getState().toSummary("interrupted");
      if (summary) useAppStore.getState().addSession(summary);
      setExitIntent(null);
      await closeMic();
      router.replace("/app");
      return;
    }

    setFinishing(true);
    const controller = new AbortController();
    requestAbortRef.current?.abort();
    requestAbortRef.current = controller;
    try {
      await closeMic();
      const ended = await finishInterview(sessionId, controller.signal);
      if (controller.signal.aborted) return;
      setExitIntent(null);
      handleServerState(ended);
    } catch (error) {
      if (controller.signal.aborted) return;
      setExitIntent(null);
      setPhase(
        useInterviewStore.getState().session?.phase ?? "awaitingUser",
        "connection",
        error instanceof Error ? error.message : t("errorConnection"),
      );
    } finally {
      setFinishing(false);
    }
  }

  const handleDraftChange = useCallback(
    (draft: string) => {
      liveDraftRef.current = draft;
      setPartialAnswer(draft);
    },
    [setPartialAnswer],
  );

  function toggleAudio() {
    if (session) useInterviewStore.getState().setAudioEnabled(!session.audioEnabled);
  }

  if (loading) {
    return (
      <main className="grid min-h-dvh place-items-center bg-background px-5">
        <div role="status" className="flex items-center gap-3 text-sm text-on-surface-variant">
          <LoaderCircle aria-hidden className="size-5 animate-spin text-primary" />
          <span>{t("roomLoading")}</span>
        </div>
      </main>
    );
  }

  if (loadError === "notFound" || !session) {
    return (
      <main className="grid min-h-dvh place-items-center bg-background px-5">
        <Panel className="w-full max-w-md p-7 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-full bg-secondary-container text-primary">
            <Activity aria-hidden className="size-6" />
          </span>
          <h1 className="mt-4 text-xl font-semibold">{t("roomNoSessionTitle")}</h1>
          <p className="mt-2 text-sm text-on-surface-variant">
            {loadError === "conflict"
              ? t("roomSessionConflict")
              : loadError === "dailyLimit"
                ? t("roomDailyLimit")
                : loadError === "generic"
                  ? t("errorConnection")
                  : t("roomNoSessionBody")}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {loadError && loadError !== "notFound" && (
              <Button variant="secondary" onClick={() => setReloadNonce((n) => n + 1)} icon={<RotateCcw aria-hidden className="size-4" />}>
                {t("retry")}
              </Button>
            )}
            <ButtonLink href="/app/interviews/new" icon={<ArrowLeft aria-hidden className="size-4" />}>
              {t("practice")}
            </ButtonLink>
          </div>
        </Panel>
      </main>
    );
  }

  if (loadError === "draft") {
    return (
      <main className="grid min-h-dvh place-items-center bg-background px-5">
        <Panel className="w-full max-w-md p-7 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-full bg-[#edf2ff] text-primary">
            <LoaderCircle aria-hidden className="size-6 animate-spin" />
          </span>
          <h1 className="mt-4 text-lg font-semibold">{t("roomDraftWaiting")}</h1>
          <div className="mt-5 flex justify-center gap-2">
            <Button variant="secondary" onClick={() => setReloadNonce((n) => n + 1)} icon={<RotateCcw aria-hidden className="size-4" />}>
              {t("retry")}
            </Button>
            <ButtonLink href="/app/interviews/new" variant="ghost">
              {t("back")}
            </ButtonLink>
          </div>
        </Panel>
      </main>
    );
  }

  const phaseKey = phaseTranslation[session.phase];
  const elapsedSeconds = computeElapsedSeconds(session.startedAt, session.serverState.endedAt, nowMs);
  const elapsedLabel = `${Math.floor(elapsedSeconds / 60).toString().padStart(2, "0")}:${(elapsedSeconds % 60).toString().padStart(2, "0")}`;
  const remainingLabel = `${Math.floor(remaining / 60).toString().padStart(2, "0")}:${(remaining % 60).toString().padStart(2, "0")}`;
  const showTimerEnd = isServerInProgress && remaining === 0;
  const roleLabel = formatRoleLabel(session.config.role);

  return (
    <main className="interview-room relative flex min-h-dvh flex-col overflow-hidden bg-[#fbfaff]">
      <header className="relative z-20 flex h-[68px] shrink-0 items-center justify-between border-b border-outline-variant/25 bg-white/95 px-4 sm:px-7">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/app"
            aria-label={t("dashboard")}
            onClick={(event) => {
              event.preventDefault();
              openLeaveDialog();
            }}
            className="grid size-10 shrink-0 place-items-center rounded-lg text-on-surface-variant transition hover:bg-surface-container-low hover:text-primary"
          >
            <ArrowLeft aria-hidden className="size-[18px]" />
          </Link>
          <span className="hidden sm:block">
            <Brand compact />
          </span>
          <span className="h-7 w-px bg-outline-variant/50" />
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold sm:text-sm">{t("roomRole")}</p>
            <p className="hidden truncate text-[10px] text-on-surface-variant sm:block">{roleLabel}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 sm:gap-3">
          <span className="hidden items-center gap-1.5 rounded-full bg-tertiary/5 px-3 py-1.5 text-[10px] font-medium text-tertiary md:inline-flex">
            <ShieldCheck aria-hidden className="size-3.5" />
            {t("roomLocalAudio")}
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[10px] font-bold tracking-wide ${
              session.phase === "paused" ? "bg-error/10 text-error" : "bg-[#edf2ff] text-primary"
            }`}
          >
            <span className={`size-1.5 rounded-full ${session.phase === "paused" ? "bg-error" : "bg-primary"}`} />
            {session.phase === "paused" ? t("phasePaused") : t("live")}
          </span>
          <button
            type="button"
            aria-label={drawerOpen ? t("closeTranscript") : t("openTranscript")}
            onClick={() => setDrawerOpen((open) => !open)}
            className="grid size-10 place-items-center rounded-lg text-on-surface-variant hover:bg-surface-container-low hover:text-primary lg:hidden"
          >
            {drawerOpen ? <PanelRightClose aria-hidden className="size-[18px]" /> : <PanelRightOpen aria-hidden className="size-[18px]" />}
          </button>
        </div>
      </header>

      <div className="relative flex min-h-0 flex-1">
        <section className="relative flex min-w-0 flex-1 flex-col items-center overflow-y-auto px-4 pb-40 pt-8 sm:px-7 sm:pt-10 lg:pb-36">
          <div className="w-full max-w-[900px] text-center">
            <div className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-[10px] font-semibold tracking-[.06em] text-on-surface-variant shadow-sm ring-1 ring-outline-variant/25">
              <span className="size-1.5 rounded-full bg-tertiary" />
              {t("roomEyebrow")}
            </div>
            <div className="relative mx-auto mt-8 grid size-[188px] place-items-center sm:size-[220px]">
              <div aria-hidden className={`absolute inset-0 rounded-full ${session.phase === "aiSpeaking" || session.phase === "userSpeaking" ? "room-pulse" : ""}`} />
              <div aria-hidden className="absolute inset-[17px] rounded-full border border-primary/10 bg-[radial-gradient(circle_at_35%_28%,#ffffff_0%,#eef1ff_56%,#e6ebff_100%)] shadow-[0_18px_45px_rgba(0,74,198,0.12)]" />
              <div
                className={`relative grid size-[112px] place-items-center rounded-full bg-gradient-to-br from-[#165ee4] via-[#1551c8] to-[#4435bf] text-white shadow-[0_10px_28px_rgba(21,81,200,0.32)] transition-transform duration-500 ${
                  session.phase === "aiSpeaking" ? "scale-[1.04]" : ""
                } sm:size-[126px]`}
              >
                <Sparkles aria-hidden className="size-11 stroke-[1.5] sm:size-12" />
                <span className="absolute -bottom-1 -right-1 grid size-9 place-items-center rounded-full border-[3px] border-[#fbfaff] bg-white text-primary shadow-sm">
                  <AudioLines aria-hidden className="size-4" />
                </span>
              </div>
            </div>
            <div className="mt-1 flex flex-col items-center">
              <p className="text-lg font-semibold tracking-[-.02em] text-on-surface sm:text-xl">AI Interviewer</p>
              <div className="mt-2 flex min-h-6 items-center gap-2 text-xs font-medium text-primary" aria-live="polite">
                <span className={`grid size-4 place-items-center ${session.phase === "aiSpeaking" || session.phase === "userSpeaking" ? "text-primary" : "text-outline"}`}>
                  <AudioLines aria-hidden className={`size-4 ${session.phase === "aiSpeaking" || session.phase === "userSpeaking" ? "animate-pulse" : ""}`} />
                </span>
                {t(phaseKey)}
              </div>
            </div>

            <div className="mx-auto mt-7 max-w-[710px] transition-all duration-300">
              <Panel className="overflow-hidden text-left">
                <div className="flex items-center gap-3 border-b border-outline-variant/25 bg-white px-4 py-3 sm:px-5">
                  <span className="grid size-8 place-items-center rounded-lg bg-primary text-white">
                    <Sparkles aria-hidden className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-semibold uppercase tracking-[.08em] text-on-surface-variant">{t("roomQuestionLabel")}</p>
                    <p className="text-[11px] font-semibold text-on-surface">{roleLabel}</p>
                  </div>
                </div>
                <div className="px-4 py-4 sm:px-5 sm:py-5">
                  <p className={`text-sm leading-6 text-on-surface sm:text-[15px] ${expandedQuestion ? "" : "line-clamp-3"}`}>{currentQuestion}</p>
                  {currentQuestion.length > 150 && (
                    <button
                      type="button"
                      onClick={() => setExpandedQuestion((value) => !value)}
                      className="mt-2 inline-flex min-h-9 items-center gap-1 text-[11px] font-semibold text-primary"
                    >
                      {expandedQuestion ? t("collapseQuestion") : t("expandQuestion")}
                      {expandedQuestion ? <ChevronUp aria-hidden className="size-3.5" /> : <ChevronDown aria-hidden className="size-3.5" />}
                    </button>
                  )}
                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-outline-variant/20 pt-3 text-[10px] text-on-surface-variant">
                    <span className="inline-flex items-center gap-1 rounded bg-[#eef0ff] px-2 py-1">
                      <Mic aria-hidden className="size-3 text-tertiary" />
                      {t("welcomeFeatureMic")}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded bg-[#eef0ff] px-2 py-1">
                      <ShieldCheck aria-hidden className="size-3 text-primary" />
                      {t("roomPrivacyNote")}
                    </span>
                    <span className="ml-auto hidden items-center gap-1 sm:inline-flex">
                      <Clock3 aria-hidden className="size-3" />
                      {elapsedLabel}
                    </span>
                  </div>
                </div>
              </Panel>
            </div>

            {currentAnswer && (
              <div className="mx-auto mt-3 max-w-[710px] animate-[page-enter_220ms_ease-out_both]">
                <div className="ml-auto max-w-[88%] rounded-2xl rounded-br-md bg-primary px-4 py-3 text-left text-sm leading-6 text-white shadow-sm sm:max-w-[75%]">
                  <span className="mb-1 block text-[10px] font-semibold text-white/75">{t("roomAnswerLabel")}</span>
                  {currentAnswer.text}
                </div>
              </div>
            )}

            {session.error === "microphone" && focusNotice && (
              <div role="status" className="mx-auto mt-4 max-w-[710px] rounded-xl border border-secondary-container bg-secondary-container/40 p-3 text-left text-xs leading-5 text-on-secondary-container">
                <MicOff aria-hidden className="mr-1 inline size-4 align-[-3px]" />
                {t("errorMicrophone")} {t("continueByText")}
              </div>
            )}

            {session.error === "connection" && (
              <div role="alert" className="mx-auto mt-4 max-w-[710px] rounded-xl bg-error/5 p-3 text-left text-xs text-error">
                {session.errorMessage ?? t("errorConnection")}
              </div>
            )}

            {needsQuestionRecovery && (
              <div role="status" className="mx-auto mt-4 flex max-w-[710px] flex-wrap items-center justify-between gap-3 rounded-xl border border-outline-variant/40 bg-white p-4 text-left text-xs text-on-surface-variant">
                <span>{t("roomMissingQuestion")}</span>
                <Button size="sm" variant="secondary" busy={recovering} onClick={() => void retryRecoverQuestion()} icon={<RotateCcw aria-hidden className="size-3.5" />}>
                  {t("roomRecoverQuestion")}
                </Button>
              </div>
            )}

            {showTimerEnd && (
              <div role="status" className="mx-auto mt-4 max-w-[710px] rounded-xl bg-secondary-container/50 px-4 py-3 text-left text-xs text-on-secondary-container">
                {t("timerEnded")}
              </div>
            )}

            {isSpeaking && (
              <InterviewAnswerComposer
                formRef={answerFormRef}
                controller={transcription}
                initialDraft={session.partialAnswer}
                submitting={isSubmitting}
                t={t}
                onDraftChange={handleDraftChange}
                onSubmit={(text) => void submitAnswer(text)}
                onManualInput={stopMicForManualInput}
                onRetry={retryTranscription}
              />
            )}

            {session.phase === "awaitingUser" && (
              <div className="mx-auto mt-5 max-w-[710px] text-center text-xs leading-5 text-on-surface-variant">
                {t("roomDescription")}
                <span className="mt-2 block">{t("answerHint")}</span>
              </div>
            )}
          </div>
        </section>

        {drawerOpen && (
          <TranscriptDrawer
            controller={transcription}
            turns={turns}
            isSpeaking={Boolean(isSpeaking)}
            t={t}
            onClose={() => setDrawerOpen(false)}
          />
        )}
      </div>

      <footer className="fixed inset-x-0 bottom-0 z-20 border-t border-outline-variant/25 bg-white/92 px-3 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 shadow-[0_-8px_26px_rgba(19,27,46,0.05)] backdrop-blur-xl sm:px-6">
        <div className="mx-auto flex max-w-[920px] flex-wrap items-center justify-center gap-2 sm:gap-3">
          <div className="mr-auto hidden min-w-[142px] items-center gap-2 text-xs text-on-surface-variant sm:flex">
            <Clock3 aria-hidden className="size-4 text-primary" />
            <span className="font-mono font-semibold tabular-nums text-on-surface">{elapsedLabel}</span>
            <span className="text-outline-variant">/</span>
            <span className="font-mono tabular-nums">{remainingLabel}</span>
          </div>
          <button
            type="button"
            aria-pressed={session.micEnabled}
            aria-label={session.micEnabled ? t("micOn") : t("micOff")}
            title={session.micEnabled ? t("micOn") : t("micOff")}
            onClick={() => void toggleMic()}
            className={`grid size-11 place-items-center rounded-full border transition duration-200 ${
              session.micEnabled
                ? "border-primary bg-[#edf2ff] text-primary hover:bg-[#e2e9ff]"
                : "border-outline-variant/70 bg-white text-on-surface-variant hover:bg-surface-container-low"
            }`}
          >
            <span className="sr-only">{session.micEnabled ? t("micOn") : t("micOff")}</span>
            {session.micEnabled ? <Mic aria-hidden className="size-[18px]" /> : <MicOff aria-hidden className="size-[18px]" />}
          </button>
          <button
            type="button"
            aria-pressed={session.audioEnabled}
            aria-label={session.audioEnabled ? t("audioOn") : t("audioOff")}
            title={session.audioEnabled ? t("audioOn") : t("audioOff")}
            onClick={toggleAudio}
            className={`grid size-11 place-items-center rounded-full border transition duration-200 ${
              session.audioEnabled
                ? "border-outline-variant/70 bg-white text-on-surface-variant hover:bg-surface-container-low"
                : "border-secondary-container bg-secondary-container/50 text-on-secondary-container"
            }`}
          >
            {session.audioEnabled ? <Volume2 aria-hidden className="size-[18px]" /> : <VolumeX aria-hidden className="size-[18px]" />}
          </button>
          {session.phase === "awaitingUser" && (
            <Button onClick={() => void beginAnswer()} icon={<Mic aria-hidden className="size-4" />}>
              {t("beginAnswer")}
            </Button>
          )}
          {isSpeaking && (
            <Button variant="secondary" disabled={isSubmitting} onClick={() => answerFormRef.current?.requestSubmit()} icon={<Check aria-hidden className="size-4" />}>
              {t("finishAnswer")}
            </Button>
          )}
          {isSubmitting && (
            <span className="inline-flex min-h-11 items-center gap-2 rounded-full bg-surface-container-low px-4 text-xs font-semibold text-on-surface-variant">
              <span className="flex gap-1" aria-hidden>
                <i className="wave-bar size-1 rounded-full bg-primary" />
                <i className="wave-bar size-1 rounded-full bg-primary" />
                <i className="wave-bar size-1 rounded-full bg-primary" />
              </span>
              {t(phaseKey)}
            </span>
          )}
          <span className="mx-1 hidden h-7 w-px bg-outline-variant/60 sm:block" />
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="hidden min-h-11 items-center gap-2 rounded-full px-3 text-xs font-medium text-on-surface-variant transition hover:bg-surface-container-low hover:text-primary sm:inline-flex"
          >
            <MoreHorizontal aria-hidden className="size-4" />
            {t("transcript")}
          </button>
          <Button variant="danger" size="sm" disabled={finishing} onClick={openEndDialog} icon={<X aria-hidden className="size-4" />} className="min-h-11 rounded-full px-4">
            {t("endInterview")}
          </Button>
        </div>
        <div className="mx-auto mt-2 flex max-w-[920px] items-center justify-center gap-1.5 text-[9px] text-on-surface-variant sm:hidden">
          <Clock3 aria-hidden className="size-3" />
          <span className="font-mono tabular-nums">{elapsedLabel}</span>
          <span>/</span>
          <span className="font-mono tabular-nums">{remainingLabel}</span>
          <span className="ml-1">· {t("roomLocalAudio")}</span>
        </div>
        {session.micEnabled && <RoomMicrophoneMeter label={t("microphone")} />}
      </footer>

      {exitIntent && (
        <div
          className="dialog-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !finishing) setExitIntent(null);
          }}
        >
          <section
            ref={endDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="exit-title"
            aria-describedby="exit-body"
            className="dialog-panel panel p-6 sm:p-7"
          >
            <div className="flex items-start gap-4">
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-error/10 text-error">
                <Pause aria-hidden className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 id="exit-title" className="text-lg font-semibold">
                  {t(exitIntent === "end" ? "confirmEndTitle" : "leaveRoomTitle")}
                </h2>
                <p id="exit-body" className="mt-2 text-sm leading-6 text-on-surface-variant">
                  {t(exitIntent === "end" ? "confirmEndBody" : "leaveRoomBody")}
                </p>
                <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <Button variant="secondary" autoFocus disabled={finishing} onClick={() => setExitIntent(null)}>
                    {t(exitIntent === "end" ? "keepPracticing" : "stayInRoom")}
                  </Button>
                  <Button
                    variant="danger"
                    busy={finishing}
                    onClick={() => void finish(exitIntent === "end" ? "completed" : "interrupted")}
                  >
                    {finishing ? t("roomFinishing") : t(exitIntent === "end" ? "endNow" : "leaveRoom")}
                  </Button>
                </div>
              </div>
              <button
                aria-label={t("close")}
                disabled={finishing}
                onClick={() => setExitIntent(null)}
                className="-mr-2 -mt-2 grid size-9 shrink-0 place-items-center rounded-lg text-on-surface-variant hover:bg-surface-container-low"
              >
                <X aria-hidden className="size-4" />
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

function RoomMicrophoneMeter({ label }: { label: string }) {
  const level = useSyncExternalStore(
    browserAudioService.subscribeLevel,
    browserAudioService.getLevel,
    browserAudioService.getLevel,
  );
  return (
    <div className="mx-auto mt-2 flex h-1 max-w-[160px] items-end justify-center gap-0.5" role="img" aria-label={label}>
      {Array.from({ length: 18 }, (_, index) => (
        <span
          key={index}
          className="w-1 rounded-full bg-primary transition-[height,opacity] duration-100"
          style={{
            height: `${Math.max(3, Math.min(14, level * (index % 4 === 0 ? 22 : 15) + 3))}px`,
            opacity: level > 0.018 ? 0.95 : 0.28,
          }}
        />
      ))}
    </div>
  );
}

type AnswerComposerProps = {
  formRef: React.RefObject<HTMLFormElement | null>;
  controller: TranscriptionController;
  initialDraft: string;
  submitting: boolean;
  t: ReturnType<typeof useCopy>;
  onDraftChange: (text: string) => void;
  onSubmit: (text: string) => void;
  onManualInput: () => Promise<void>;
  onRetry: () => Promise<void>;
};

function InterviewAnswerComposer({
  formRef,
  controller,
  initialDraft,
  submitting,
  t,
  onDraftChange,
  onSubmit,
  onManualInput,
  onRetry,
}: AnswerComposerProps) {
  const transcription = useTranscription(controller);
  const [editingText, setEditingText] = useState<string | null>(initialDraft || null);
  const editingRef = useRef(false);
  const latestDraftRef = useRef(initialDraft);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const recognizedText = combineTranscript(transcription.finalTranscript, transcription.interimTranscript);
  const value = editingText ?? recognizedText;

  useEffect(() => {
    textareaRef.current?.focus();
  }, []);
  useEffect(() => {
    if (!editingRef.current && (transcription.status === "starting" || transcription.status === "listening")) {
      setEditingText(null);
    }
  }, [transcription.status]);
  useEffect(() => {
    onDraftChange(value);
  }, [onDraftChange, value]);

  function handleChange(event: ChangeEvent<HTMLTextAreaElement>) {
    const next = event.target.value;
    latestDraftRef.current = next;
    setEditingText(next);
    onDraftChange(next);
    const recognitionMayBeActive =
      transcription.status === "starting" ||
      transcription.status === "listening" ||
      transcription.status === "stopping" ||
      transcription.status === "error";

    if (!recognitionMayBeActive) {
      controller.replaceTranscript(next);
      return;
    }

    if (editingRef.current) return;
    editingRef.current = true;
    void (async () => {
      await onManualInput();
      await controller.stop();
      controller.replaceTranscript(latestDraftRef.current);
      editingRef.current = false;
    })();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    await controller.stop();
    const answer = editingRef.current || editingText !== null ? latestDraftRef.current : controller.getTranscript();
    if (!answer.trim()) return;
    if (editingRef.current || editingText !== null) controller.replaceTranscript(answer);
    onSubmit(answer);
  }

  const statusMessage = getTranscriptionStatusMessage(transcription, t);
  const statusTone =
    transcription.status === "error" || transcription.status === "unsupported"
      ? "text-error"
      : transcription.status === "listening"
        ? "text-tertiary"
        : "text-on-surface-variant";

  return (
    <form ref={formRef} onSubmit={(event) => void handleSubmit(event)} className="mx-auto mt-4 w-full max-w-[710px] animate-[page-enter_220ms_ease-out_both]">
      <label htmlFor="answer-draft" className="sr-only">
        {t("roomAnswerLabel")}
      </label>
      <div className="rounded-2xl border border-outline-variant/45 bg-white p-2 shadow-[0_8px_24px_rgba(19,27,46,0.06)] focus-within:border-primary/45 focus-within:shadow-[0_0_0_3px_rgba(37,99,235,.09)]">
        <textarea
          id="answer-draft"
          ref={textareaRef}
          rows={3}
          maxLength={5000}
          disabled={submitting}
          value={value}
          onChange={handleChange}
          placeholder={t("answerPlaceholder")}
          aria-describedby="answer-hint speech-status"
          className="min-h-20 w-full resize-y border-0 bg-transparent px-3 py-2 text-sm leading-6 outline-none placeholder:text-outline focus:outline-none disabled:opacity-60"
        />
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant/20 px-2 pt-2">
          <span className="text-[10px] text-on-surface-variant">{t("roomTypeHint")}</span>
          <Button type="submit" size="sm" busy={submitting} disabled={!value.trim() || submitting} icon={<ArrowUp aria-hidden className="size-4" />}>
            {t("finishAnswer")}
          </Button>
        </div>
      </div>
      <p id="answer-hint" className="mt-2 text-[10px] text-on-surface-variant">
        {t("answerHint")}
      </p>
      <div id="speech-status" role="status" aria-live="polite" className={`flex min-h-4 items-start justify-between gap-3 text-[10px] ${statusTone}`}>
        <span>{statusMessage}</span>
        {(transcription.status === "stopped" || transcription.status === "error") && (
          <button type="button" onClick={() => void onRetry()} className="shrink-0 font-semibold text-primary hover:underline">
            {t("speechRetry")}
          </button>
        )}
      </div>
    </form>
  );
}

function getTranscriptionStatusMessage(snapshot: TranscriptionSnapshot, t: ReturnType<typeof useCopy>): string {
  if (snapshot.status === "starting") return t("speechStarting");
  if (snapshot.status === "listening") return t("speechListening");
  if (snapshot.status === "stopping") return t("speechStopping");
  if (snapshot.status === "stopped") return t("speechStopped");
  if (snapshot.status === "unsupported") return t("speechUnsupported");
  if (snapshot.status !== "error") return "";
  switch (snapshot.error) {
    case "not-allowed":
    case "service-not-allowed":
      return t("speechErrorPermission");
    case "audio-capture":
      return t("speechErrorCapture");
    case "network":
      return t("speechErrorNetwork");
    case "language-not-supported":
      return t("speechErrorLanguage");
    case "no-speech":
      return t("speechErrorNoSpeech");
    default:
      return t("speechErrorGeneric");
  }
}

type TranscriptDrawerProps = {
  controller: TranscriptionController;
  turns: ConversationTurn[];
  isSpeaking: boolean;
  t: ReturnType<typeof useCopy>;
  onClose: () => void;
};

function TranscriptDrawer({ controller, turns, isSpeaking, t, onClose }: TranscriptDrawerProps) {
  const transcription = useTranscription(controller);
  const hasCurrentTranscript =
    transcription.finalTranscript.trim().length > 0 || transcription.interimTranscript.trim().length > 0;
  const isEmpty = turns.length === 0 && !(isSpeaking && hasCurrentTranscript);

  return (
    <>
      <button aria-label={t("closeTranscript")} className="fixed inset-0 z-30 cursor-default bg-on-surface/20 backdrop-blur-[1px] lg:hidden" onClick={onClose} />
      <aside aria-label={t("transcript")} className="drawer-panel fixed inset-y-0 right-0 z-40 flex w-[min(92vw,390px)] flex-col border-l border-outline-variant/35 bg-white shadow-2xl lg:static lg:z-10 lg:w-[360px] lg:shrink-0 lg:shadow-none">
        <div className="flex min-h-[68px] items-center gap-3 border-b border-outline-variant/30 px-5">
          <span className="grid size-9 place-items-center rounded-lg bg-[#edf2ff] text-primary">
            <AudioLines aria-hidden className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-semibold">{t("transcript")}</h2>
            <p className="text-[10px] text-on-surface-variant">{t("transcriptDrawerHelp")}</p>
          </div>
          <button type="button" aria-label={t("closeTranscript")} onClick={onClose} className="grid size-10 place-items-center rounded-lg text-on-surface-variant hover:bg-surface-container-low">
            <X aria-hidden className="size-5" />
          </button>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-5" aria-live="polite">
          {turns.map((turn) => (
            <TranscriptBubble key={turn.id} turn={turn} t={t} />
          ))}
          {isSpeaking && hasCurrentTranscript && (
            <div aria-label={t("liveTranscript")} aria-live="off" className="rounded-xl border border-primary/15 bg-[#f6f7ff] p-3.5 text-xs leading-5 text-on-surface">
              <p className="mb-1 text-[9px] font-semibold uppercase tracking-wide text-primary">{t("liveTranscript")}</p>
              <p className="whitespace-pre-wrap">
                {transcription.finalTranscript}
                <span className="italic text-on-surface-variant">
                  {transcription.interimTranscript ? `${transcription.finalTranscript ? " " : ""}${transcription.interimTranscript}` : ""}
                </span>
              </p>
            </div>
          )}
          {isEmpty && (
            <div className="grid h-full place-items-center px-5 text-center text-xs leading-5 text-on-surface-variant">
              {t("transcriptEmpty")}
            </div>
          )}
        </div>
        <div className="border-t border-outline-variant/30 bg-surface-container-low/60 p-4 text-[10px] leading-5 text-on-surface-variant">
          <ShieldCheck aria-hidden className="mr-1 inline size-3.5 align-[-3px] text-tertiary" />
          {t("roomPrivacyNote")}
        </div>
      </aside>
    </>
  );
}

function TranscriptBubble({ turn, t }: { turn: ConversationTurn; t: ReturnType<typeof useCopy> }) {
  const ai = turn.speaker === "ai";
  return (
    <div className={`flex gap-2.5 ${ai ? "items-start" : "flex-row-reverse items-start"}`}>
      <span className={`grid size-8 shrink-0 place-items-center rounded-full ${ai ? "bg-primary text-white" : "bg-surface-container-high text-on-surface-variant"}`}>
        {ai ? <Sparkles aria-hidden className="size-4" /> : <Mic aria-hidden className="size-4" />}
      </span>
      <div className={`max-w-[88%] rounded-2xl px-3.5 py-3 ${ai ? "rounded-tl-md bg-surface-container-low text-on-surface" : "rounded-tr-md bg-primary text-white"}`}>
        <p className={`mb-1 text-[9px] font-semibold uppercase tracking-wide ${ai ? "text-on-surface-variant" : "text-white/70"}`}>
          {ai ? t("roomRole") : t("roomAnswerLabel")}
        </p>
        <p className="whitespace-pre-wrap text-xs leading-5">{turn.text}</p>
      </div>
    </div>
  );
}
