"use client";

import { usePathname } from "next/navigation";
import { AuthGuard } from "@/features/app-shell/components/auth-guard";
import { AppShell } from "@/features/app-shell/components/app-shell";
import { FlowHeader } from "@/shared/components/flow-header";
import { useAppStore } from "@/features/app-shell/model/app-store";

export default function ApplicationLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const setupStep = useAppStore((state) => state.setupStep);
  const isLive = pathname.endsWith("/live");
  const isSetupFlow = pathname.endsWith("/interviews/new");
  const isDeviceCheck = pathname.endsWith("/device-check");
  const isCompleted = pathname.endsWith("/completed");
  return (
    <AuthGuard>
      {isLive || isCompleted ? <>{children}</> : isSetupFlow || isDeviceCheck ? <div className="min-h-dvh pt-16"><FlowHeader activeStep={isDeviceCheck ? 2 : setupStep} />{children}</div> : <AppShell>{children}</AppShell>}
    </AuthGuard>
  );
}
