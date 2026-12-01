"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, ArrowUpRight, AudioLines, Mic2, Plus, ShieldCheck } from "lucide-react";
import { useAppStore } from "@/features/app-shell/model/app-store";
import { useAuthStore } from "@/features/auth/model/auth-store";
import { SessionCard } from "@/features/history/components/session-card";
import { useCopy } from "@/shared/i18n/use-copy";
import { Button } from "@/shared/ui/button";
import { SectionHeading } from "@/shared/components/section-heading";

export function DashboardPage() {
  const t = useCopy();
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const sessions = useAppStore((state) => state.sessions);
  const resetConfig = useAppStore((state) => state.resetConfig);
  const setStep = useAppStore((state) => state.setSetupStep);
  function start() { resetConfig(); setStep(0); router.push("/app/interviews/new"); }
  const recent = sessions.slice(0, 3);
  return <div className="page-enter"><SectionHeading title={`${t("greeting")} ${user?.displayName?.split(" ")[0] ?? ""}`} description={t("dashboardSubtitle")} trailing={<Button onClick={start} icon={<Plus aria-hidden className="size-4" />}>{t("newInterview")}</Button>} />
    <section className="relative overflow-hidden rounded-2xl border border-primary/10 bg-[#edf2ff] p-5 sm:p-8"><div aria-hidden className="absolute -right-12 -top-20 size-64 rounded-full bg-white/60 blur-2xl" /><div className="relative grid items-center gap-6 md:grid-cols-[minmax(0,1fr)_auto]"><div className="max-w-[620px]"><h2 className="text-xl font-semibold leading-tight tracking-tight sm:text-2xl">{sessions.length ? t("returningTitle") : t("firstSessionTitle")}</h2><p className="mt-2 max-w-xl text-sm leading-6 text-on-surface-variant">{sessions.length ? t("returningBody") : t("firstSessionBody")}</p><Button className="mt-5" onClick={start} icon={<ArrowRight aria-hidden className="size-4" />}>{t("newInterview")}</Button></div><div className="hidden size-40 place-items-center rounded-full border-[12px] border-white/55 bg-white/80 text-primary shadow-sm md:grid"><AudioLines aria-hidden className="size-16" /></div></div></section>
    <div className="mt-9 flex items-center justify-between gap-4"><h2 className="text-lg font-semibold">{t("recentSessions")}</h2><Link href="/app/history" className="inline-flex min-h-10 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-primary hover:bg-primary/5">{t("viewAll")}<ArrowUpRight aria-hidden className="size-4" /></Link></div>
    {recent.length ? <div className="mt-4 space-y-3">{recent.map((session) => <SessionCard key={session.id} session={session} compact />)}</div> : <div className="mt-4 rounded-2xl border border-dashed border-outline-variant bg-white/70 px-5 py-9 text-center"><span className="mx-auto grid size-12 place-items-center rounded-xl bg-surface-container-low text-primary"><Mic2 aria-hidden className="size-6" /></span><h3 className="mt-4 text-sm font-semibold">{t("emptyHistoryTitle")}</h3><p className="mx-auto mt-1 max-w-md text-xs leading-5 text-on-surface-variant">{t("emptyHistoryBody")}</p><Button className="mt-4" variant="secondary" onClick={start}>{t("newInterview")}</Button></div>}
    <div className="mt-8 flex flex-wrap items-center gap-3 rounded-xl border border-outline-variant/30 bg-white p-4 text-xs leading-5 text-on-surface-variant"><ShieldCheck aria-hidden className="size-4 shrink-0 text-tertiary" />{t("privacyBody")}</div>
  </div>;
}
