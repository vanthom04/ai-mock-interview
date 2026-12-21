"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Clock3, LayoutDashboard, LogOut, Mic2, UserRound } from "lucide-react";
import { useAuthStore } from "@/features/auth/model/auth-store";
import { useInterviewStore } from "@/features/interview-session/model/interview-store";
import { useCopy } from "@/shared/i18n/use-copy";
import { Brand } from "@/shared/components/brand";
import { LanguageSwitch } from "@/shared/components/language-switch";

const navItems = [
  { href: "/app", key: "dashboard" as const, icon: LayoutDashboard },
  { href: "/app/interviews/new", key: "practice" as const, icon: Mic2 },
  { href: "/app/history", key: "history" as const, icon: Clock3 },
  { href: "/app/profile", key: "profile" as const, icon: UserRound },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const t = useCopy();
  const user = useAuthStore((state) => state.user);
  const signOut = useAuthStore((state) => state.signOut);
  const error = useAuthStore((state) => state.error);
  const session = useInterviewStore((state) => state.session);
  const isLive = pathname.endsWith("/live");
  const isFlow = pathname.includes("/interviews/") && !pathname.endsWith("/report");

  async function exitAccount() {
    if (session && isLive) {
      const confirmed = window.confirm(t("confirmEndBody"));
      if (!confirmed) return;
      useInterviewStore.getState().finish("interrupted");
    }
    try { await signOut(); } catch { return; }
    router.replace("/");
  }

  if (isLive) return <main className="min-h-dvh">{children}</main>;
  if (isFlow) return <div className="min-h-dvh bg-background">{children}</div>;

  return (
    <div className="min-h-dvh bg-background lg:grid lg:grid-cols-[232px_minmax(0,1fr)]">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[232px] flex-col border-r border-outline-variant/35 bg-white px-4 py-5 lg:flex">
        <div className="px-2"><Brand /></div>
        <nav aria-label="Main navigation" className="mt-9 flex flex-col gap-1">{navItems.map((item) => {
          const active = item.href === "/app" ? pathname === item.href : pathname.startsWith(item.href);
          const Icon = item.icon;
          return <Link key={item.href} href={item.href} className={`soft-transition flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium ${active ? "bg-[#eef2ff] text-primary" : "text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface"}`}><Icon aria-hidden className="size-[18px]" />{t(item.key)}</Link>;
        })}</nav>
        <div className="mt-auto border-t border-outline-variant/40 pt-4"><div className="flex items-center gap-3 px-2"><span className="grid size-9 place-items-center rounded-full bg-primary text-sm font-semibold text-white">{user?.displayName.slice(0, 1).toUpperCase()}</span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{user?.displayName}</span><span className="block truncate text-xs text-on-surface-variant">{user?.email}</span></span></div><button onClick={() => void exitAccount()} className="mt-3 flex min-h-10 w-full items-center gap-3 rounded-lg px-3 text-sm text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface"><LogOut aria-hidden className="size-[18px]" />{t("signOut")}</button></div>
      </aside>
      <div className="min-w-0 lg:col-start-2">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-outline-variant/30 bg-white/90 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
          <div className="flex items-center gap-3"><div className="lg:hidden"><Brand compact /></div><div className="hidden text-sm font-medium text-on-surface sm:block">{t(pathname.startsWith("/app/history") ? "history" : pathname.startsWith("/app/profile") ? "profile" : pathname.includes("/report") ? "reportTitle" : "dashboard")}</div></div>
          <div className="flex items-center gap-2 sm:gap-3"><LanguageSwitch small /><span className="hidden text-sm text-on-surface-variant md:block">{user?.displayName}</span><span className="grid size-8 place-items-center rounded-full bg-primary/10 text-primary"><UserRound aria-hidden className="size-4" /></span></div>
        </header>
        <main className="page-enter mx-auto min-h-[calc(100dvh-64px)] w-full max-w-[1440px] px-4 pb-28 pt-8 sm:px-6 lg:px-8 lg:pb-12">{error && <p role="alert" className="mb-4 text-sm text-error">{error}</p>}{children}</main>
        <nav aria-label="Mobile navigation" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-outline-variant/40 bg-white/95 px-2 pb-[max(8px,env(safe-area-inset-bottom))] pt-2 backdrop-blur-xl lg:hidden">{navItems.map((item) => { const Icon = item.icon; const active = item.href === "/app" ? pathname === item.href : pathname.startsWith(item.href); return <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-lg text-[10px] ${active ? "text-primary" : "text-on-surface-variant"}`}><Icon aria-hidden className="size-[18px]" /><span>{t(item.key)}</span></Link>; })}</nav>
      </div>
    </div>
  );
}
