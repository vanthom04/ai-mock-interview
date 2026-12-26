"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ArrowLeft, AudioLines, Check, CircleAlert, Headphones, Mic2, ShieldCheck, Volume2 } from "lucide-react";
import { InterviewParamsSchema } from "@mock-interview/contracts";
import { Value } from "typebox/value";
import { browserAudioService, microphoneError } from "../services/browser-audio-service";
import { formatRoleLabel } from "@/features/interview-session/domain/models";
import { useAppStore } from "@/features/app-shell/model/app-store";
import { useInterviewStore } from "@/features/interview-session/model/interview-store";
import { useCopy } from "@/shared/i18n/use-copy";
import { Button } from "@/shared/ui/button";
import { Panel } from "@/shared/ui/panel";

type MicState = "idle" | "checking" | "ready" | "denied" | "unavailable" | "noSignal" | "failed";

function resolveInterviewId(fromQuery: string | null, fromStore: string | null): string | null {
  if (fromQuery && Value.Check(InterviewParamsSchema, { id: fromQuery })) return fromQuery;
  if (fromStore && Value.Check(InterviewParamsSchema, { id: fromStore })) return fromStore;
  return null;
}

export function DeviceCheckPage() {
  return (
    <Suspense fallback={<main className="page-enter page-shell px-4 pb-16 pt-7 sm:px-6 lg:px-8" />}>
      <DeviceCheckContent />
    </Suspense>
  );
}

function DeviceCheckContent() {
  const t = useCopy();
  const router = useRouter();
  const search = useSearchParams();
  const config = useAppStore((state) => state.config);
  const interviewId = resolveInterviewId(search.get("interviewId"), config.interviewId);
  const [mic, setMic] = useState<MicState>("idle");
  const [speakerPlayed, setSpeakerPlayed] = useState(false);
  const [speakerBusy, setSpeakerBusy] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const hasSignal = useRef(false);
  const checkId = useRef(0);

  useEffect(() => {
    useAppStore.getState().setSetupStep(2);
    return () => { checkId.current += 1; void browserAudioService.stop(); };
  }, []);

  async function checkMicrophone() {
    const activeCheck = ++checkId.current;
    setMic("checking");
    hasSignal.current = false;
    try {
      let timeoutId = 0;
      const timeout = new Promise<never>((_, reject) => { timeoutId = window.setTimeout(() => reject(new DOMException("Microphone permission timed out.", "NotAllowedError")), 15_000); });
      try {
        await Promise.race([browserAudioService.start((value) => {
          if (value > 0.018) hasSignal.current = true;
        }), timeout]);
      } finally {
        window.clearTimeout(timeoutId);
      }
      if (activeCheck !== checkId.current) return;
      await new Promise((resolve) => window.setTimeout(resolve, 1600));
      if (activeCheck !== checkId.current) return;
      setMic(hasSignal.current ? "ready" : "noSignal");
    } catch (error) {
      if (activeCheck !== checkId.current) return;
      setMic(microphoneError(error));
      await browserAudioService.stop();
    }
  }

  function cancelMicrophoneCheck() {
    checkId.current += 1;
    setMic("idle");
    void browserAudioService.stop();
  }

  async function playSound() {
    setSpeakerBusy(true);
    try {
      await browserAudioService.playTestTone();
      setSpeakerPlayed(true);
    } catch {
      setSpeakerPlayed(false);
    } finally {
      setSpeakerBusy(false);
    }
  }

  function continueToInterview() {
    if (!interviewId) {
      router.push("/app/interviews/new");
      return;
    }
    void browserAudioService.stop();
    useInterviewStore.getState().start({ ...config, interviewId }, interviewId);
    router.push(`/app/interviews/${interviewId}/live`);
  }

  const micLabel = mic === "ready" ? t("micReady") : mic === "checking" ? t("micChecking") : mic === "denied" ? t("micDenied") : mic === "unavailable" ? t("deviceUnavailable") : mic === "noSignal" ? t("micNoSignal") : mic === "failed" ? t("errorMicrophone") : t("micIdle");
  const canContinue = mic === "ready" && speakerPlayed && interviewId !== null;

  return (
    <main className="page-enter page-shell px-4 pb-16 pt-7 sm:px-6 lg:px-8">
      <div className="mb-7"><Link href="/app/interviews/new" className="inline-flex min-h-9 items-center gap-2 rounded-lg pr-2 text-xs font-medium text-on-surface-variant hover:text-primary"><ArrowLeft aria-hidden className="size-4" />{t("back")}</Link><h1 className="mt-4 text-[28px] font-semibold leading-tight tracking-[-.02em] text-on-surface sm:text-[32px]">{t("deviceTitle")}</h1><p className="mt-2 max-w-2xl text-sm text-on-surface-variant">{t("deviceSubtitle")}</p></div>
      <div className="grid items-start gap-6 lg:grid-cols-12 lg:gap-8">
        <div className="space-y-5 lg:col-span-8">
          <Panel className="p-5 sm:p-6"><div className="flex items-start gap-4"><div className="grid size-12 shrink-0 place-items-center rounded-xl bg-[#edf2ff] text-primary"><Mic2 aria-hidden className="size-6" /></div><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">{t("microphone")}</h2><p className="mt-1 text-xs text-on-surface-variant">{micLabel}</p></div><span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${mic === "ready" ? "bg-tertiary/10 text-tertiary" : mic === "denied" || mic === "failed" || mic === "unavailable" ? "bg-error/10 text-error" : "bg-surface-container-low text-on-surface-variant"}`}><span className={`size-1.5 rounded-full ${mic === "ready" ? "bg-tertiary" : mic === "denied" || mic === "failed" || mic === "unavailable" ? "bg-error" : "bg-outline-variant"}`} />{mic === "ready" ? t("summaryReady") : mic === "checking" ? t("loading") : t("micIdle")}</span></div><p className="mt-3 max-w-xl text-sm leading-6 text-on-surface-variant">{t("micPermissionHelp")}</p>
              <DeviceMicrophoneMeter label={t("microphone")} ready={mic === "ready"} />
              {mic === "denied" && <div role="alert" className="mt-4 flex gap-2 rounded-lg bg-error/5 p-3 text-xs leading-5 text-error"><CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />{t("deviceDeniedHelp")}</div>}
              {mic === "noSignal" && <div role="status" className="mt-4 flex gap-2 rounded-lg bg-secondary-container/50 p-3 text-xs leading-5 text-on-secondary-container"><AudioLines aria-hidden className="mt-0.5 size-4 shrink-0" />{t("micNoSignal")} · Nói vài từ vào micro rồi thử lại.</div>}
              {(mic === "unavailable" || mic === "failed") && <div role="alert" className="mt-4 rounded-lg bg-error/5 p-3 text-xs leading-5 text-error">{micLabel}</div>}
              <div className="mt-5 flex flex-wrap items-center gap-3">{mic === "checking" ? <Button variant="secondary" onClick={cancelMicrophoneCheck}>{t("cancel")}</Button> : <Button onClick={() => void checkMicrophone()} icon={mic === "ready" ? <Check aria-hidden className="size-4" /> : <Mic2 aria-hidden className="size-4" />} variant={mic === "ready" ? "secondary" : "primary"}>{mic === "idle" ? t("requestMicrophone") : t("retryMicrophone")}</Button>}<span className="text-xs text-on-surface-variant">{t("deviceTextFallback")}</span></div>
            </div></div></Panel>
          <Panel className="p-5 sm:p-6"><div className="flex items-start gap-4"><div className="grid size-12 shrink-0 place-items-center rounded-xl bg-surface-container text-primary"><Headphones aria-hidden className="size-6" /></div><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">{t("speaker")}</h2><p className="mt-1 text-xs text-on-surface-variant">{speakerPlayed ? t("speakerReady") : t("micIdle")}</p></div><span className={`grid size-8 place-items-center rounded-full ${speakerPlayed ? "bg-tertiary/10 text-tertiary" : "bg-surface-container-low text-outline"}`}>{speakerPlayed ? <Check aria-hidden className="size-4" /> : <Volume2 aria-hidden className="size-4" />}</span></div><p className="mt-3 text-sm text-on-surface-variant">Phát một âm thanh ngắn để xác nhận loa hoặc tai nghe của bạn.</p><Button className="mt-5" variant="secondary" onClick={() => void playSound()} busy={speakerBusy} icon={<Volume2 aria-hidden className="size-4" />}>{t("playTestSound")}</Button></div></div></Panel>
        </div>
        <Panel className="overflow-hidden lg:sticky lg:top-24 lg:col-span-4"><div className="flex items-center gap-3 bg-surface-container-low p-5"><span className="grid size-9 place-items-center rounded-lg bg-primary text-on-primary"><ShieldCheck aria-hidden className="size-[18px]" /></span><div><h2 className="text-sm font-semibold">{t("summaryTitle")}</h2><p className="text-xs text-on-surface-variant">{t("summaryHint")}</p></div></div><div className="space-y-3 p-5"><div className="rounded-lg bg-surface-container-low p-3"><span className="text-[11px] font-semibold text-on-surface-variant">{t("targetRole")}</span><p className="mt-1 text-sm font-semibold">{formatRoleLabel(config.role) || "—"}</p></div><div className="rounded-lg bg-surface-container-low p-3"><span className="text-[11px] font-semibold text-on-surface-variant">{t("duration")}</span><p className="mt-1 text-sm font-medium">{config.duration} {config.language === "vi" ? "phút" : "minutes"}</p></div><div className="rounded-lg bg-secondary-container/45 p-3 text-xs leading-5 text-on-secondary-container"><AudioLines aria-hidden className="mr-1 inline size-4 align-[-3px]" />{t("speechFeatureNotice")}</div><div className="pt-2"><Button className="w-full" disabled={!canContinue} onClick={continueToInterview} icon={<span aria-hidden>→</span>}>{t("enterInterview")}</Button>{!canContinue && <p className="mt-2 text-center text-[11px] leading-5 text-on-surface-variant">{t("deviceContinueHint")}</p>}</div></div></Panel>
      </div>
      <div className="mt-5"><button type="button" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)} className="text-xs font-medium text-primary hover:underline">{expanded ? "Ẩn hướng dẫn quyền micro" : "Không thấy yêu cầu cấp quyền?"}</button>{expanded && <div className="mt-3 max-w-3xl rounded-xl border border-outline-variant/50 bg-white p-4 text-xs leading-6 text-on-surface-variant">Trên Chrome hoặc Edge, chọn biểu tượng điều khiển trang cạnh thanh địa chỉ, đặt Microphone thành Allow rồi tải lại trang. Trình duyệt chỉ cho phép micro trong HTTPS hoặc localhost.</div>}</div>
    </main>
  );
}

function DeviceMicrophoneMeter({ label, ready }: { label: string; ready: boolean }) {
  const level = useSyncExternalStore(browserAudioService.subscribeLevel, browserAudioService.getLevel, browserAudioService.getLevel);
  return <div className="mt-5 flex min-h-12 items-center gap-2 rounded-lg bg-surface-container-low px-3" role="img" aria-label={label}>
    <div className="flex h-8 flex-1 items-center justify-center gap-1" aria-hidden>{Array.from({ length: 24 }, (_, index) => <span key={index} className="w-1 rounded-full bg-primary transition-[height,opacity] duration-100" style={{ height: `${Math.max(4, Math.min(28, level * (index % 5 === 0 ? 44 : 32) + 4))}px`, opacity: ready ? 1 : .25 }} />)}</div>
    <span className="min-w-12 text-right font-mono text-[11px] text-on-surface-variant">{ready ? `${Math.round(level * 100)}%` : "—"}</span>
  </div>;
}
