"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, AudioLines, Check, Mic2, ShieldCheck, Sparkles, type LucideIcon } from "lucide-react";
import { useAuthStore } from "@/features/auth/model/auth-store";
import { Brand } from "@/shared/components/brand";
import { LanguageSwitch } from "@/shared/components/language-switch";
import { ButtonLink } from "@/shared/ui/button";
import { useCopy } from "@/shared/i18n/use-copy";

export function WelcomePage() {
  const t = useCopy();
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const hydrated = useAuthStore((state) => state.hydrated);

  useEffect(() => {
    if (hydrated && user) {
      router.replace("/app");
    }
  }, [hydrated, router, user]);

  if (!hydrated || user) {
    return <div className="min-h-dvh bg-background"><div role="status" className="sr-only">{t("loading")}</div></div>;
  }
  const features: Array<{ icon: LucideIcon; key: "welcomeFeatureMic" | "welcomeFeatureStar" | "welcomeFeatureCv" }> = [
    { icon: Mic2, key: "welcomeFeatureMic" },
    { icon: Sparkles, key: "welcomeFeatureStar" },
    { icon: Check, key: "welcomeFeatureCv" },
  ];
  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-background">
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden"><div className="absolute -left-36 top-[38%] size-[450px] rounded-full bg-[#d8f7e6]/45 blur-[110px]" /><div className="absolute -right-32 top-[12%] size-[480px] rounded-full bg-[#e3eaff]/55 blur-[120px]" /></div>
      <header className="relative z-10 flex h-[68px] items-center justify-between border-b border-outline-variant/20 bg-white/85 px-5 backdrop-blur-lg sm:px-8"><span className="w-24 sm:w-36" /><Brand /><div className="flex w-24 justify-end sm:w-36"><LanguageSwitch small /></div></header>
      <main className="page-enter relative z-10 flex flex-1 items-center justify-center px-5 py-14 sm:px-8"><div className="w-full max-w-[720px] text-center">
        <div className="inline-flex items-center gap-2 rounded-full bg-[#f1f3ff] px-3 py-1.5 text-[10px] font-semibold tracking-[.04em] text-on-surface-variant"><span className="size-1.5 rounded-full bg-tertiary" />{t("welcomeEyebrow")}<span className="text-outline-variant">·</span><span className="text-primary">Voice-First <AudioLines aria-hidden className="ml-0.5 inline size-3 align-[-2px]" /></span></div>
        <h1 className="mx-auto mt-4 max-w-2xl text-[30px] font-semibold leading-[1.18] tracking-[-.035em] text-on-surface sm:text-[40px]">{t("welcomeTitle")}<br /><span className="text-primary">{t("welcomeTitleAccent")}</span></h1>
        <p className="mx-auto mt-3 max-w-[620px] text-sm leading-6 text-on-surface-variant sm:text-[15px]">{t("welcomeBody")}</p>
        <article className="mx-auto mt-7 max-w-[640px] overflow-hidden rounded-xl bg-white text-left shadow-[0_8px_24px_rgba(19,27,46,0.08)] ring-1 ring-outline-variant/20">
          <div className="flex items-center gap-3 bg-surface-container-low px-4 py-3"><span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary text-white"><Mic2 aria-hidden className="size-5" /></span><div className="min-w-0 flex-1"><p className="text-xs font-semibold text-on-surface">{t("welcomeCardTitle")}</p><p className="mt-0.5 text-[11px] text-on-surface-variant">{t("welcomeCardSubtitle")}</p></div><span className="grid size-10 place-items-center rounded-full bg-white text-primary"><AudioLines aria-hidden className="size-5" /></span></div>
          <div className="px-4 py-4 sm:px-5"><p className="flex gap-2 text-[13px] italic leading-5 text-on-surface-variant"><span className="font-bold not-italic text-primary">”</span>{t("welcomeQuestion")}</p><div className="mt-3 flex flex-wrap gap-1.5">{features.map(({ icon: Icon, key }) => <span key={key} className="inline-flex items-center gap-1 rounded bg-[#eef0ff] px-2 py-1 text-[10px] font-medium text-on-surface-variant"><Icon aria-hidden className="size-3 text-primary" />{t(key)}</span>)}</div></div>
        </article>
        <div className="mt-6 flex flex-col items-center gap-3">
          <ButtonLink href={user ? "/app" : "/login?from=%2Fapp"} size="lg" className="min-w-[220px]" icon={<ArrowRight aria-hidden className="size-[18px]" />}>{t("getStarted")}</ButtonLink>
          <p className="flex max-w-full items-center justify-center gap-2 px-2 text-center text-[11px] leading-5 text-on-surface-variant"><ShieldCheck aria-hidden className="size-3.5 shrink-0 text-tertiary" /><span>{t("welcomePrivacy")}</span></p>
        </div>
      </div></main>
      <footer className="relative z-10 flex min-h-12 flex-wrap items-center justify-between gap-2 border-t border-outline-variant/20 bg-white/65 px-5 py-3 text-[10px] text-on-surface-variant sm:px-8"><span className="flex items-center gap-2"><span className="size-1.5 rounded-full bg-tertiary-container" />{t("welcomeFooter")}</span><span>© 2026 InterviewLab</span></footer>
    </div>
  );
}
