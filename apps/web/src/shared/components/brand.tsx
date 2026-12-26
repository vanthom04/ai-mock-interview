"use client";

import Link from "next/link";
import { AudioLines } from "lucide-react";
import { useAuthStore } from "@/features/auth/model/auth-store";
import { useCopy } from "@/shared/i18n/use-copy";

export function Brand({ compact = false }: { compact?: boolean }) {
  const t = useCopy();
  const user = useAuthStore((state) => state.user);
  return (
    <Link href={user ? "/app" : "/"} aria-label={t("brand")} className="inline-flex items-center gap-2.5 rounded-lg text-on-surface no-underline">
      <span className="grid size-9 place-items-center rounded-lg bg-primary text-on-primary shadow-sm"><AudioLines aria-hidden className="size-[18px]" /></span>
      {!compact && <span className="text-[15px] font-semibold tracking-tight">Interview<span className="text-primary">Lab</span></span>}
    </Link>
  );
}
