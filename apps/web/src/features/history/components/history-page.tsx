"use client";

import { useMemo, useState } from "react";
import { ArrowDownWideNarrow, ClipboardList, Trash2 } from "lucide-react";
import { useAppStore } from "@/features/app-shell/model/app-store";
import type { SessionStatus } from "@/features/interview-session/domain/models";
import { SessionCard } from "./session-card";
import { useCopy } from "@/shared/i18n/use-copy";
import { SectionHeading } from "@/shared/components/section-heading";
import { Button } from "@/shared/ui/button";

export function HistoryPage() {
  const t = useCopy();
  const sessions = useAppStore((state) => state.sessions);
  const clearSessions = useAppStore((state) => state.clearSessions);
  const removeSession = useAppStore((state) => state.removeSession);
  const [filter, setFilter] = useState<SessionStatus | "all">("all");
  const [sortNewest, setSortNewest] = useState(true);
  const [deleteAllOpen, setDeleteAllOpen] = useState(false);
  const filtered = useMemo(() => sessions.filter((session) => filter === "all" || session.status === filter).sort((a, b) => sortNewest ? b.createdAt.localeCompare(a.createdAt) : a.createdAt.localeCompare(b.createdAt)), [sessions, filter, sortNewest]);
  return <div className="page-enter"><SectionHeading title={t("historyTitle")} description={t("historySubtitle")} trailing={sessions.length ? <Button variant="secondary" size="sm" icon={<Trash2 aria-hidden className="size-4" />} onClick={() => setDeleteAllOpen(true)}>{t("clearHistory")}</Button> : undefined} />
    <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex flex-wrap gap-2" role="group" aria-label={t("historyTitle")}>{(["all", "completed", "interrupted"] as const).map((status) => { const label = status === "all" ? t("filterAll") : status === "completed" ? t("filterCompleted") : t("filterInterrupted"); return <button key={status} type="button" aria-pressed={filter === status} onClick={() => setFilter(status)} className={`soft-transition min-h-9 rounded-full px-4 text-xs font-semibold ${filter === status ? "bg-primary text-white" : "bg-white text-on-surface-variant hover:bg-surface-container-low"}`}>{label}</button>; })}</div><button type="button" aria-pressed={sortNewest} onClick={() => setSortNewest((value) => !value)} className="inline-flex min-h-9 items-center gap-2 rounded-lg px-3 text-xs font-medium text-on-surface-variant hover:bg-white"><ArrowDownWideNarrow aria-hidden className="size-4" />{t("sortNewest")}</button></div>
    {filtered.length ? <div className="mt-5 space-y-3">{filtered.map((session) => <SessionCard key={session.id} session={session} onRemove={() => removeSession(session.id)} />)}</div> : <div className="mt-5 rounded-2xl border border-dashed border-outline-variant bg-white px-5 py-12 text-center"><span className="mx-auto grid size-12 place-items-center rounded-xl bg-surface-container-low text-primary"><ClipboardList aria-hidden className="size-6" /></span><h2 className="mt-4 text-sm font-semibold">{t("emptyHistoryTitle")}</h2><p className="mt-1 text-xs text-on-surface-variant">{t("emptyHistoryBody")}</p></div>}
    {deleteAllOpen && <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setDeleteAllOpen(false); }}><section role="alertdialog" aria-modal="true" aria-labelledby="clear-history-title" className="dialog-panel rounded-2xl bg-white p-6"><span className="grid size-11 place-items-center rounded-xl bg-error/10 text-error"><Trash2 aria-hidden className="size-5" /></span><h2 id="clear-history-title" className="mt-4 text-lg font-semibold">{t("clearHistory")}</h2><p className="mt-2 text-sm leading-6 text-on-surface-variant">{t("clearHistoryConfirm")}</p><div className="mt-6 flex justify-end gap-2"><Button variant="secondary" onClick={() => setDeleteAllOpen(false)}>{t("cancel")}</Button><Button variant="danger" onClick={() => { clearSessions(); setDeleteAllOpen(false); }}>{t("deleteHistory")}</Button></div></section></div>}
  </div>;
}
