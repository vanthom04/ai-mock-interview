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
  const restoreError = useAuthStore((state) => state.restoreError);
  const hydrate = useAuthStore((state) => state.hydrate);
  useEffect(() => {
    if (!hydrated || restoreError) return;
    if (!user) router.replace(`/login?from=${encodeURIComponent(pathname)}`);
  }, [hydrated, pathname, restoreError, router, user]);
  if (hydrated && restoreError) return <main className="mx-auto max-w-lg px-5 py-10"><p role="alert">{restoreError}</p><button className="mt-4 text-primary underline" onClick={() => void hydrate()}>{t("retry")}</button></main>;
  if (!hydrated || !user) return <div className="min-h-dvh bg-background"><div role="status" className="sr-only">{t("loading")}</div><GuardSkeleton /></div>;
  return children;
}
