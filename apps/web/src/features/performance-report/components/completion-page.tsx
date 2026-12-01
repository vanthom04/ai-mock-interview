"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Check, CircleAlert, Clock3, LoaderCircle, RotateCcw } from "lucide-react";
import { useAppStore } from "@/features/app-shell/model/app-store";
import { useInterviewStore } from "@/features/interview-session/model/interview-store";
import { useCopy } from "@/shared/i18n/use-copy";
import { Brand } from "@/shared/components/brand";
import { Button, ButtonLink } from "@/shared/ui/button";
import { Panel } from "@/shared/ui/panel";

type AnalysisState = "loading" | "ready" | "error";

export function CompletionPage({ sessionId }: { sessionId: string }) {
  const t = useCopy();
  const language = useAppStore((state) => state.language);
  const session = useInterviewStore((state) => state.session?.id === sessionId ? state.session : null);
  const summary = useAppStore((state) => state.sessions.find((item) => item.id === sessionId));
  const [analysis, setAnalysis] = useState<AnalysisState>("loading");
  const [attempt, setAttempt] = useState(0);
  const role = session?.config.role ?? summary?.role ?? (language === "vi" ? "Buổi luyện phỏng vấn" : "Interview practice");
  const duration = session?.elapsedSeconds ? Math.max(1, Math.round(session.elapsedSeconds / 60)) : summary?.durationMinutes ?? 0;

  useEffect(() => {
    const forceError = new URLSearchParams(window.location.search).get("analysis") === "error" && attempt === 0;
    const timer = window.setTimeout(() => setAnalysis(forceError ? "error" : "ready"), 950);
    return () => window.clearTimeout(timer);
  }, [attempt]);

  return <main className="min-h-dvh bg-background"><header className="flex h-16 items-center border-b border-outline-variant/25 bg-white px-5 sm:px-8"><Brand /></header><div className="page-enter mx-auto flex min-h-[calc(100dvh-64px)] max-w-[820px] items-center justify-center px-5 py-10"><Panel className="w-full overflow-hidden"><div className="p-6 text-center sm:p-10"><span className="mx-auto grid size-[72px] place-items-center rounded-full bg-tertiary/10 text-tertiary">{analysis === "loading" ? <LoaderCircle aria-hidden className="size-8 animate-spin" /> : analysis === "error" ? <CircleAlert aria-hidden className="size-8 text-error" /> : <Check aria-hidden className="size-9" />}</span><h1 className="mt-5 text-[26px] font-semibold tracking-[-.02em]">{analysis === "error" ? t("analysisError") : t("completeTitle")}</h1><p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-on-surface-variant">{t("completeSubtitle")}</p>
          <div className="mt-7 grid gap-3 text-left sm:grid-cols-2"><div className="rounded-xl bg-surface-container-low p-4"><p className="text-[11px] font-semibold text-on-surface-variant">{t("targetRole")}</p><p className="mt-1 text-sm font-semibold">{role}</p></div><div className="rounded-xl bg-surface-container-low p-4"><p className="text-[11px] font-semibold text-on-surface-variant">{t("timeElapsed")}</p><p className="mt-1 flex items-center gap-1.5 text-sm font-semibold"><Clock3 aria-hidden className="size-4 text-primary" />{duration} {language === "vi" ? "phút" : "minutes"}</p></div></div>
          <div aria-live="polite" className="mt-7 min-h-16">{analysis === "loading" ? <div role="status" className="flex flex-col items-center gap-3 text-xs text-on-surface-variant"><span className="flex gap-1"><i className="skeleton size-2 rounded-full" /><i className="skeleton size-2 rounded-full" /><i className="skeleton size-2 rounded-full" /></span>{t("analysisLoading")}</div> : analysis === "error" ? <div role="alert" className="rounded-lg bg-error/5 p-3 text-sm text-error">{t("analysisError")}</div> : <p className="text-sm font-medium text-tertiary">{t("analysisReady")}</p>}</div>
          {analysis === "ready" && <ButtonLink href={`/app/interviews/${sessionId}/report`} className="mt-2" icon={<ArrowRight aria-hidden className="size-4" />}>{t("openReport")}</ButtonLink>}{analysis === "error" && <Button className="mt-2" variant="secondary" onClick={() => { setAnalysis("loading"); setAttempt((value) => value + 1); }} icon={<RotateCcw aria-hidden className="size-4" />}>{t("analysisRetry")}</Button>}
          <div className="mt-5"><Link href="/app" className="text-xs font-medium text-on-surface-variant hover:text-primary">{t("dashboard")}</Link></div>
        </div></Panel></div></main>;
}
