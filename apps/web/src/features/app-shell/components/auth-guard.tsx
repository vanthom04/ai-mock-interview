"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuthStore } from "@/features/auth/model/auth-store";
import { useCopy } from "@/shared/i18n/use-copy";

function GuardSkeleton() {
  return <main aria-label="Loading account" className="mx-auto max-w-6xl px-5 py-10"><div className="skeleton mb-8 h-12 max-w-sm rounded-xl" /><div className="grid gap-5 md:grid-cols-2"><div className="skeleton h-52 rounded-2xl" /><div className="skeleton h-52 rounded-2xl" /></div></main>;
}

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const t = useCopy();
  const user = useAuthStore((state) => state.user);
  const hydrated = useAuthStore((state) => state.hydrated);
  useEffect(() => {
    if (!hydrated) return;
    if (!user) router.replace(`/login?from=${encodeURIComponent(pathname)}`);
  }, [hydrated, pathname, router, user]);
  if (!hydrated || !user) return <div className="min-h-dvh bg-background"><div role="status" className="sr-only">{t("loading")}</div><GuardSkeleton /></div>;
  return children;
}
