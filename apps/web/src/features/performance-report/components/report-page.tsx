"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, ChevronDown, CircleHelp, Download, FileText, Lightbulb, MessageSquareText, RotateCcw, Target, UsersRound } from "lucide-react";
import { useAppStore } from "@/features/app-shell/model/app-store";
import { useInterviewStore } from "@/features/interview-session/model/interview-store";
import { useCopy } from "@/shared/i18n/use-copy";
import { Button, ButtonLink } from "@/shared/ui/button";
import { Panel } from "@/shared/ui/panel";
import { SectionHeading } from "@/shared/components/section-heading";

const criterionKeys = ["rubricCommunication", "rubricRelevance", "rubricKnowledge", "rubricProblemSolving", "rubricBehavior"] as const;
const criterionIcons = [MessageSquareText, Target, FileText, Lightbulb, UsersRound];

export function ReportPage({ sessionId }: { sessionId: string }) {
  const t = useCopy();
  const router = useRouter();
  const language = useAppStore((state) => state.language);
  const summary = useAppStore((state) => state.sessions.find((item) => item.id === sessionId));
  const session = useInterviewStore((state) => state.session?.id === sessionId ? state.session : null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const role = session?.config.role ?? summary?.role ?? (language === "vi" ? "Buổi luyện phỏng vấn" : "Interview practice");
  const turns = session?.turns ?? [];
  const questionTurns = turns.filter((turn) => turn.speaker === "ai");
  const answerTurns = turns.filter((turn) => turn.speaker === "user");
  const turnCount = summary?.turnCount ?? turns.length;
  const created = session?.startedAt ?? summary?.createdAt;
  const date = created ? new Intl.DateTimeFormat(language === "vi" ? "vi-VN" : "en-US", { dateStyle: "medium" }).format(new Date(created)) : "—";

  function practiceAgain() {
    const config = session?.config ?? summary?.config;
    if (config) useAppStore.getState().updateConfig({ ...config, cv: null, jobDescription: "" });
    useAppStore.getState().setSetupStep(0);
    router.push("/app/interviews/new");
  }

  return <div className="page-enter"><SectionHeading title={t("reportTitle")} description={role} trailing={<Button variant="secondary" size="sm" onClick={() => window.print()} icon={<Download aria-hidden className="size-4" />}>{language === "vi" ? "In / lưu PDF" : "Print / save PDF"}</Button>} />
    <Panel className="overflow-hidden"><div className="flex flex-wrap items-center justify-between gap-4 bg-surface-container-low p-5 sm:p-6"><div><h2 className="text-sm font-semibold">{t("reportOverview")}</h2><p className="mt-1 text-xs text-on-surface-variant">{date}</p></div><span className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-on-surface-variant">{t("reportUnscored")}</span></div><div className="grid gap-3 p-5 sm:grid-cols-3 sm:p-6"><OverviewMetric label={t("targetRole")} value={role} /><OverviewMetric label={t("duration")} value={`${summary?.durationMinutes ?? (session ? Math.max(1, Math.round(session.elapsedSeconds / 60)) : 0)} ${language === "vi" ? "phút" : "minutes"}`} /><OverviewMetric label={t("turnCount")} value={String(turnCount)} /></div></Panel>
    <div className="mt-6 grid gap-6 xl:grid-cols-12"><section className="xl:col-span-7"><h2 className="mb-3 text-lg font-semibold">{t("reportCriteria")}</h2><Panel className="divide-y divide-outline-variant/30 px-4 sm:px-5">{criterionKeys.map((key, index) => { const Icon = criterionIcons[index]; return <div key={key} className="flex min-h-[68px] items-center gap-3 py-3"><span className="grid size-9 place-items-center rounded-lg bg-surface-container-low text-primary"><Icon aria-hidden className="size-[18px]" /></span><span className="flex-1 text-sm font-medium">{t(key)}</span><span className="rounded-full bg-surface-container-low px-3 py-1 text-[10px] font-semibold text-on-surface-variant">{t("reportUnscored")}</span></div>; })}</Panel><p className="mt-2 text-[11px] leading-5 text-on-surface-variant">{t("reportNoScore")}</p></section>
      <div className="space-y-6 xl:col-span-5"><section><h2 className="mb-3 text-lg font-semibold">{t("reflectionTitle")}</h2><Panel className="p-5"><p className="mb-4 text-xs leading-5 text-on-surface-variant">{t("reflectionPrompt")}</p><ul className="space-y-3">{[t("reflectionStrength1"), t("reflectionStrength2")].map((item) => <li key={item} className="flex gap-2 text-xs leading-5"><Check aria-hidden className="mt-0.5 size-4 shrink-0 text-tertiary" />{item}</li>)}</ul></Panel></section><section><h2 className="mb-3 text-lg font-semibold">{t("reportImprovements")}</h2><Panel className="p-5"><ul className="space-y-3">{[t("reflectionImprove1"), t("reflectionImprove2"), t("reflectionImprove3")].map((item) => <li key={item} className="flex gap-2 text-xs leading-5 text-on-surface-variant"><Lightbulb aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />{item}</li>)}</ul></Panel></section></div>
    </div>
    <section className="mt-7"><h2 className="mb-3 text-lg font-semibold">{t("questionReview")}</h2>{questionTurns.length ? <div className="space-y-3">{questionTurns.map((question, index) => { const answer = answerTurns[index]; const open = expanded === question.id; return <Panel key={question.id} className="overflow-hidden"><button type="button" aria-expanded={open} onClick={() => setExpanded(open ? null : question.id)} className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left"><span className="grid size-8 shrink-0 place-items-center rounded-lg bg-surface-container-low text-primary"><MessageSquareText aria-hidden className="size-4" /></span><span className="flex-1 text-xs font-semibold">{question.text}</span><ChevronDown aria-hidden className={`size-4 text-outline transition-transform ${open ? "rotate-180" : ""}`} /></button>{open && <div className="grid gap-3 border-t border-outline-variant/25 bg-surface-container-low/45 p-4 sm:grid-cols-2"><div><p className="text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">{language === "vi" ? "AI hỏi" : "AI question"}</p><p className="mt-1 text-xs leading-5">{question.text}</p></div><div><p className="text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">{language === "vi" ? "Câu trả lời" : "Your answer"}</p><p className="mt-1 text-xs leading-5 text-on-surface-variant">{answer?.text ?? t("noTranscript")}</p></div></div>}</Panel>; })}</div> : <Panel className="flex items-center gap-3 p-5 text-xs leading-5 text-on-surface-variant"><CircleHelp aria-hidden className="size-5 shrink-0 text-primary" />{t("noTranscript")}</Panel>}</section>
    <div className="mt-7 flex flex-wrap justify-end gap-3"><ButtonLink href="/app/history" variant="secondary">{t("history")}</ButtonLink><Button onClick={practiceAgain} icon={<RotateCcw aria-hidden className="size-4" />}>{t("nextPractice")}</Button></div>
  </div>;
}

function OverviewMetric({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0 rounded-xl bg-surface-container-low p-4"><p className="text-[11px] font-semibold text-on-surface-variant">{label}</p><p className="mt-1 truncate text-sm font-semibold">{value}</p></div>;
}
