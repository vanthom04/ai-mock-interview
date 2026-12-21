"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, Link2, LogOut, ShieldCheck, Trash2, UserRound } from "lucide-react";
import { useAuthStore } from "@/features/auth/model/auth-store";
import { useAppStore } from "@/features/app-shell/model/app-store";
import { useCopy } from "@/shared/i18n/use-copy";
import { LanguageSwitch } from "@/shared/components/language-switch";
import { GoogleIcon } from "@/shared/components/google-icon";
import { SectionHeading } from "@/shared/components/section-heading";
import { Button } from "@/shared/ui/button";
import { Panel } from "@/shared/ui/panel";

function mapLinkError(code: string | null) {
  const normalized = code?.toLowerCase();
  if (normalized === "access_denied" || normalized === "user_cancelled") return null;
  if (
    normalized === "account_already_linked_to_different_user" ||
    normalized === "social_account_already_linked" ||
    normalized === "linked_account_already_exists"
  ) {
    return "linkGoogleAlreadyLinkedOther" as const;
  }
  if (normalized === "email_doesn't_match" || normalized === "email_mismatch") {
    return "linkGoogleEmailMismatch" as const;
  }
  return "linkGoogleFailed" as const;
}

export function ProfilePage() {
  return (
    <Suspense fallback={<div className="page-enter" />}>
      <ProfilePageContent />
    </Suspense>
  );
}

function ProfilePageContent() {
  const t = useCopy();
  const router = useRouter();
  const search = useSearchParams();
  const user = useAuthStore((state) => state.user);
  const pending = useAuthStore((state) => state.pending);
  const signOut = useAuthStore((state) => state.signOut);
  const listLinkedProviders = useAuthStore((state) => state.listLinkedProviders);
  const linkGoogle = useAuthStore((state) => state.linkGoogle);
  const clearSessions = useAppStore((state) => state.clearSessions);

  const [providers, setProviders] = useState<string[] | null>(null);
  const [providersLoadFailed, setProvidersLoadFailed] = useState(false);
  const [providersReload, setProvidersReload] = useState(0);
  const [linkActionError, setLinkActionError] = useState<string | null>(null);
  const [dismissCallbackError, setDismissCallbackError] = useState(false);

  const callbackErrorKey =
    !dismissCallbackError && search.has("linkError") ? mapLinkError(search.get("error")) : null;
  const linkErrorMessage = linkActionError ?? (callbackErrorKey ? t(callbackErrorKey) : null);
  const hasGoogle = providers?.includes("google") ?? false;

  useEffect(() => {
    if (!user) return;
    let active = true;
    listLinkedProviders()
      .then((linked) => {
        if (!active) return;
        setProviders(linked);
        setProvidersLoadFailed(false);
      })
      .catch(() => {
        if (!active) return;
        setProvidersLoadFailed(true);
      });
    return () => {
      active = false;
    };
  }, [listLinkedProviders, providersReload, user]);

  async function exit() {
    try {
      await signOut();
      router.replace("/");
    } catch {
      /* The auth store exposes the error in AppShell. */
    }
  }

  async function connectGoogle() {
    setLinkActionError(null);
    setDismissCallbackError(true);
    try {
      await linkGoogle("/app/profile");
    } catch (error) {
      setLinkActionError(error instanceof Error ? error.message : t("linkGoogleFailed"));
    }
  }

  function clearHistory() {
    if (window.confirm(t("clearHistoryConfirm"))) clearSessions();
  }

  return (
    <div className="page-enter">
      <SectionHeading title={t("profileTitle")} description={t("account")} />
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel className="p-5 sm:p-6">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <UserRound aria-hidden className="size-4 text-primary" />
            {t("account")}
          </h2>
          <div className="mt-5 flex items-center gap-4">
            <span className="grid size-14 place-items-center rounded-full bg-primary text-lg font-semibold text-white">
              {user?.displayName.slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{user?.displayName}</p>
              <p className="truncate text-xs text-on-surface-variant">{user?.email}</p>
            </div>
          </div>

          <div className="mt-6 rounded-xl bg-surface-container-low p-4">
            <h3 className="flex items-center gap-2 text-xs font-semibold">
              <Link2 aria-hidden className="size-3.5 text-primary" />
              {t("connectedAccounts")}
            </h3>
            {providersLoadFailed ? (
              <div className="mt-2.5 flex items-center justify-between gap-2 text-xs text-error">
                <p role="alert">{t("linkGoogleLoadFailed")}</p>
                <button
                  type="button"
                  onClick={() => {
                    setProvidersLoadFailed(false);
                    setProvidersReload((count) => count + 1);
                  }}
                  className="font-semibold text-primary hover:underline"
                >
                  {t("retry")}
                </button>
              </div>
            ) : providers === null ? (
              <p className="mt-2.5 text-xs text-on-surface-variant">{t("loading")}</p>
            ) : (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-medium text-on-surface">{t("googleAccount")}</span>
                {hasGoogle ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-tertiary/10 px-2.5 py-1 text-xs font-semibold text-tertiary">
                    <CheckCircle2 aria-hidden className="size-3.5" />
                    {t("googleLinked")}
                  </span>
                ) : user?.emailVerified ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    busy={pending}
                    icon={<GoogleIcon />}
                    onClick={() => void connectGoogle()}
                  >
                    {t("linkGoogle")}
                  </Button>
                ) : (
                  <p className="text-xs text-on-surface-variant">{t("linkGoogleVerifyFirst")}</p>
                )}
              </div>
            )}
            {linkErrorMessage && (
              <p role="alert" className="mt-2.5 text-xs text-error">
                {linkErrorMessage}
              </p>
            )}
          </div>

          <Button className="mt-6" variant="secondary" onClick={() => void exit()} icon={<LogOut aria-hidden className="size-4" />}>
            {t("signOut")}
          </Button>
        </Panel>

        <Panel className="p-5 sm:p-6">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <ShieldCheck aria-hidden className="size-4 text-primary" />
            {t("defaultLanguage")}
          </h2>
          <p className="mt-2 text-xs leading-5 text-on-surface-variant">{t("chooseLanguage")}</p>
          <div className="mt-4">
            <LanguageSwitch />
          </div>
          <div className="mt-6 rounded-xl bg-surface-container-low p-4">
            <h3 className="text-xs font-semibold">{t("privacyTitle")}</h3>
            <p className="mt-1 text-xs leading-5 text-on-surface-variant">{t("privacyBody")}</p>
          </div>
          <Button className="mt-5" variant="secondary" onClick={clearHistory} icon={<Trash2 aria-hidden className="size-4" />}>
            {t("clearHistory")}
          </Button>
        </Panel>
      </div>
    </div>
  );
}
