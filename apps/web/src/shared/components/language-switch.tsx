"use client";

import { useAppStore } from "@/features/app-shell/model/app-store";
import { useCopy } from "@/shared/i18n/use-copy";

export function LanguageSwitch({ small = false }: { small?: boolean }) {
  const language = useAppStore((state) => state.language);
  const setLanguage = useAppStore((state) => state.setLanguage);
  const t = useCopy();
  return (
    <div aria-label={t("language")} className={`inline-flex items-center rounded-lg bg-surface-container-low p-1 ${small ? "text-[11px]" : "text-xs"}`} role="group">
      {(["vi", "en"] as const).map((value) => (
        <button key={value} type="button" aria-pressed={language === value} onClick={() => setLanguage(value)} className={`soft-transition min-h-8 rounded-md px-2.5 font-medium ${language === value ? "bg-white text-primary shadow-sm" : "text-on-surface-variant hover:text-on-surface"}`}>
          {value === "vi" ? t("vietnamese") : t("english")}
        </button>
      ))}
    </div>
  );
}
