"use client";

import { CircleHelp, UserRound } from "lucide-react";
import { Brand } from "./brand";
import { LanguageSwitch } from "./language-switch";
import { useCopy } from "@/shared/i18n/use-copy";

export function FlowHeader({ activeStep }: { activeStep?: 0 | 1 | 2 }) {
  const t = useCopy();
  const steps = [t("stepProfile"), t("stepPreferences"), t("stepReview")];
  return (
    <header className="fixed inset-x-0 top-0 z-40 h-16 border-b border-outline-variant/30 bg-white/90 shadow-header backdrop-blur-xl">
      <div className="page-shell flex h-full items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Brand />
        {activeStep !== undefined && <nav aria-label="Setup progress" className="hidden items-center gap-3 md:flex">{steps.map((step, index) => <div key={step} className="flex items-center gap-3"><span className={`text-xs font-semibold ${index === activeStep ? "text-primary" : index < activeStep ? "text-on-surface" : "text-on-surface-variant"}`}>{step}</span>{index < steps.length - 1 && <span aria-hidden className="text-outline-variant">›</span>}</div>)}</nav>}
        <div className="flex items-center gap-2 sm:gap-3"><LanguageSwitch small /><button type="button" title={t("help")} aria-label={t("help")} className="grid size-9 place-items-center rounded-lg text-on-surface-variant hover:bg-surface-container-high"><CircleHelp aria-hidden className="size-5" /></button><span className="hidden size-8 place-items-center rounded-full bg-primary text-white sm:grid"><UserRound aria-hidden className="size-4" /></span></div>
      </div>
    </header>
  );
}
