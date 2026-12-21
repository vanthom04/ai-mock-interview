"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/features/auth/model/auth-store";
import { safeAppPath } from "@/features/auth/domain/auth-redirect";
import { useCopy } from "@/shared/i18n/use-copy";

export default function AuthCallbackPage() {
  const router = useRouter();
  const t = useCopy();
  const { user, hydrated, restoreError, hydrate } = useAuthStore();
  useEffect(() => {
    if (!hydrated || restoreError) return;
    router.replace(user ? safeAppPath(new URLSearchParams(window.location.search).get("from")) : "/login?oauthError=1");
  }, [user, hydrated, restoreError, router]);
  return (
    <main className="mx-auto max-w-lg px-5 py-10">
      {restoreError ? (
        <>
          <p role="alert">{t("googleSignInFailed")}</p>
          <button className="mt-4 text-primary underline" onClick={() => void hydrate()}>
            {t("retry")}
          </button>
        </>
      ) : (
        <p role="status">{t("loading")}</p>
      )}
    </main>
  );
}
