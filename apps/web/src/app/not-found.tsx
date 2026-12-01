"use client";

import { ArrowLeft, SearchX } from "lucide-react";
import { useCopy } from "@/shared/i18n/use-copy";
import { Brand } from "@/shared/components/brand";
import { ButtonLink } from "@/shared/ui/button";

export default function NotFound() {
  const t = useCopy();
  return <main className="grid min-h-dvh place-items-center px-5 py-12"><div className="w-full max-w-md text-center"><div className="mb-10 flex justify-center"><Brand /></div><div className="mx-auto mb-5 grid size-16 place-items-center rounded-2xl bg-surface-container text-primary"><SearchX aria-hidden className="size-8" /></div><h1 className="text-2xl font-semibold">{t("notFoundTitle")}</h1><p className="mt-2 text-on-surface-variant">{t("notFoundBody")}</p><ButtonLink href="/" className="mt-7" icon={<ArrowLeft aria-hidden className="size-4" />}>{t("returnHome")}</ButtonLink></div></main>;
}
