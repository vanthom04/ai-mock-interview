"use client";

import { useRouter } from "next/navigation";
import { LogOut, ShieldCheck, Trash2, UserRound } from "lucide-react";
import { useAuthStore } from "@/features/auth/model/auth-store";
import { useAppStore } from "@/features/app-shell/model/app-store";
import { useCopy } from "@/shared/i18n/use-copy";
import { LanguageSwitch } from "@/shared/components/language-switch";
import { SectionHeading } from "@/shared/components/section-heading";
import { Button } from "@/shared/ui/button";
import { Panel } from "@/shared/ui/panel";

export function ProfilePage() {
  const t = useCopy();
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const signOut = useAuthStore((state) => state.signOut);
  const clearSessions = useAppStore((state) => state.clearSessions);
  async function exit() { await signOut(); router.replace("/"); }
  function clearHistory() { if (window.confirm(t("clearHistoryConfirm"))) clearSessions(); }
  return <div className="page-enter"><SectionHeading title={t("profileTitle")} description={t("account")} />
    <div className="grid gap-5 lg:grid-cols-2"><Panel className="p-5 sm:p-6"><h2 className="flex items-center gap-2 text-sm font-semibold"><UserRound aria-hidden className="size-4 text-primary" />{t("account")}</h2><div className="mt-5 flex items-center gap-4"><span className="grid size-14 place-items-center rounded-full bg-primary text-lg font-semibold text-white">{user?.displayName.slice(0, 1).toUpperCase()}</span><div className="min-w-0"><p className="truncate text-sm font-semibold">{user?.displayName}</p><p className="truncate text-xs text-on-surface-variant">{user?.email}</p></div></div><Button className="mt-6" variant="secondary" onClick={() => void exit()} icon={<LogOut aria-hidden className="size-4" />}>{t("signOut")}</Button></Panel>
      <Panel className="p-5 sm:p-6"><h2 className="flex items-center gap-2 text-sm font-semibold"><ShieldCheck aria-hidden className="size-4 text-primary" />{t("defaultLanguage")}</h2><p className="mt-2 text-xs leading-5 text-on-surface-variant">{t("chooseLanguage")}</p><div className="mt-4"><LanguageSwitch /></div><div className="mt-6 rounded-xl bg-surface-container-low p-4"><h3 className="text-xs font-semibold">{t("privacyTitle")}</h3><p className="mt-1 text-xs leading-5 text-on-surface-variant">{t("privacyBody")}</p></div><Button className="mt-5" variant="secondary" onClick={clearHistory} icon={<Trash2 aria-hidden className="size-4" />}>{t("clearHistory")}</Button></Panel>
    </div>
  </div>;
}
