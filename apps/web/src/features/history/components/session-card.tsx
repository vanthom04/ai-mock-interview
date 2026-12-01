"use client";

import { ArrowRight, CalendarDays, Clock3, RotateCcw, Trash2 } from "lucide-react";
import type { SessionSummary } from "@/features/interview-session/domain/models";
import { useAppStore } from "@/features/app-shell/model/app-store";
import { useCopy } from "@/shared/i18n/use-copy";
import { ButtonLink } from "@/shared/ui/button";

export function SessionCard({ session, onRemove, compact = false }: { session: SessionSummary; onRemove?: () => void; compact?: boolean }) {
  const t = useCopy();
  const language = useAppStore((state) => state.language);
  const setConfig = useAppStore((state) => state.updateConfig);
  const setSetupStep = useAppStore((state) => state.setSetupStep);
  const completed = session.status === "completed";
  const date = new Intl.DateTimeFormat(language === "vi" ? "vi-VN" : "en-US", { dateStyle: "medium" }).format(new Date(session.createdAt));
  function practiceAgain() {
    setConfig({ ...session.config, cv: null, jobDescription: "" });
    setSetupStep(0);
  }
  return <article className="rounded-xl border border-outline-variant/35 bg-white p-4 shadow-sm sm:p-5"><div className="flex flex-col gap-4 sm:flex-row sm:items-center"><div className="grid size-11 shrink-0 place-items-center rounded-xl bg-surface-container-low text-primary"><CalendarDays aria-hidden className="size-5" /></div><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="truncate text-sm font-semibold">{session.role}</h3><span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${completed ? "bg-tertiary/10 text-tertiary" : "bg-secondary-container text-on-secondary-container"}`}>{completed ? t("sessionCompleted") : t("sessionInterrupted")}</span></div><div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-on-surface-variant"><span className="inline-flex items-center gap-1"><CalendarDays aria-hidden className="size-3.5" />{date}</span><span className="inline-flex items-center gap-1"><Clock3 aria-hidden className="size-3.5" />{session.durationMinutes} {language === "vi" ? "phút" : "min"}</span></div></div><div className="flex items-center gap-2 sm:justify-end"><ButtonLink href={`/app/interviews/${session.id}/report`} variant="secondary" size="sm" icon={<ArrowRight aria-hidden className="size-4" />}>{t("viewReport")}</ButtonLink><ButtonLink href="/app/interviews/new" onClick={practiceAgain} variant="ghost" size="sm" aria-label={t("practiceAgain")} icon={<RotateCcw aria-hidden className="size-4" />}>{compact ? "" : t("practiceAgain")}</ButtonLink>{onRemove && <button type="button" onClick={onRemove} aria-label={t("delete")} className="grid size-9 place-items-center rounded-lg text-on-surface-variant hover:bg-error/5 hover:text-error"><Trash2 aria-hidden className="size-4" /></button>}</div></div></article>;
}
