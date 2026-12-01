"use client";

import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { useEffect, useRef, useState, type DragEvent, type ChangeEvent } from "react";
import { ArrowRight, BriefcaseBusiness, Check, CircleAlert, FileText, FileUp, LoaderCircle, Search, ShieldCheck, Trash2, Upload, X } from "lucide-react";
import { interviewConfigSchema, type InterviewConfigInput } from "@/features/interview-session/domain/validation";
import { defaultInterviewConfig, experienceLevels, interviewDurations, interviewTypes, type CvDocument, type ExperienceLevel, type InterviewDuration, type InterviewType } from "@/features/interview-session/domain/models";
import { useAppStore } from "@/features/app-shell/model/app-store";
import { useCopy } from "@/shared/i18n/use-copy";
import { Button } from "@/shared/ui/button";
import { Panel } from "@/shared/ui/panel";
import { SectionHeading } from "@/shared/components/section-heading";

const roleSuggestions = ["Chuyên viên Marketing", "Kỹ sư phần mềm", "Kế toán tổng hợp", "Nhân viên Kinh doanh", "Chuyên viên Nhân sự", "Quản lý Dự án"];
type FormValues = InterviewConfigInput;

export function SetupWizard() {
  const t = useCopy();
  const router = useRouter();
  const config = useAppStore((state) => state.config);
  const step = useAppStore((state) => state.setupStep);
  const setStep = useAppStore((state) => state.setSetupStep);
  const saveConfig = useAppStore((state) => state.updateConfig);
  const inputRef = useRef<HTMLInputElement>(null);
  const [previewFile, setPreviewFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [fileError, setFileError] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [validationError, setValidationError] = useState("");
  const form = useForm<FormValues>({
    defaultValues: { ...defaultInterviewConfig, ...config },
    mode: "onBlur",
  });
  const role = useWatch({ control: form.control, name: "role" });
  const cv = useWatch({ control: form.control, name: "cv" });
  const language = useWatch({ control: form.control, name: "language" });
  const level = useWatch({ control: form.control, name: "level" });
  const type = useWatch({ control: form.control, name: "type" });
  const duration = useWatch({ control: form.control, name: "duration" });
  const jobDescription = useWatch({ control: form.control, name: "jobDescription" });

  function syncConfig() {
    saveConfig(form.getValues());
  }

  async function chooseFile(file?: File) {
    if (!file) return;
    setFileError("");
    const extension = file.name.split(".").pop()?.toLowerCase();
    if (!extension || !["pdf", "docx"].includes(extension) || file.size > 10 * 1024 * 1024) {
      setFileError(t("cvInvalid"));
      form.setValue("cv", null, { shouldValidate: true });
      saveConfig({ cv: null });
      return;
    }
    setUploading(true);
    await new Promise((resolve) => window.setTimeout(resolve, 650));
    const mimeType = extension === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    const document: CvDocument = { id: `cv-${Date.now().toString(36)}`, name: file.name, mimeType, sizeBytes: file.size, status: "ready" };
    setPreviewFile(file);
    form.setValue("cv", document, { shouldDirty: true, shouldValidate: true });
    saveConfig({ cv: document });
    setUploading(false);
    if (inputRef.current) inputRef.current.value = "";
  }

  function onFileInput(event: ChangeEvent<HTMLInputElement>) {
    void chooseFile(event.target.files?.[0]);
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    void chooseFile(event.dataTransfer.files?.[0]);
  }

  function removeCv() {
    setPreviewFile(null);
    form.setValue("cv", null, { shouldDirty: true, shouldValidate: true });
    saveConfig({ cv: null });
  }

  function setPreference<K extends "level" | "type" | "language" | "duration">(key: K, value: FormValues[K]) {
    form.setValue(key, value as never, { shouldDirty: true });
    saveConfig({ [key]: value });
  }

  async function advance() {
    setValidationError("");
    if (step === 0) {
      const values = form.getValues();
      if (!values.role.trim()) { setValidationError("role"); return; }
      if (!values.cv) { setValidationError("cv"); return; }
      syncConfig();
      setStep(1);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (step === 1) {
      syncConfig();
      setStep(2);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    const parsed = interviewConfigSchema.safeParse(form.getValues());
    if (!parsed.success) {
      setValidationError(parsed.error.issues.some((issue) => issue.path[0] === "cv") ? "cv" : "role");
      setStep(0);
      return;
    }
    saveConfig(parsed.data);
    router.push("/app/interviews/device-check");
  }

  function back() {
    if (step > 0) setStep((step - 1) as 0 | 1 | 2);
    else router.push("/app");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const levelLabel: Record<ExperienceLevel, string> = { fresher: t("levelFresher"), junior: t("levelJunior"), mid: t("levelMid"), senior: t("levelSenior") };
  const typeLabel: Record<InterviewType, string> = { professional: t("typeProfessional"), behavioral: t("typeBehavioral"), comprehensive: t("typeComprehensive") };
  const typeDescription: Record<InterviewType, string> = { professional: t("typeProfessionalBody"), behavioral: t("typeBehavioralBody"), comprehensive: t("typeComprehensiveBody") };

  return <main className="page-enter page-shell px-4 pb-14 pt-7 sm:px-6 lg:px-8">
    {step === 0 && <><SectionHeading title={t("setupTitle")} description={t("setupSubtitle")} /><div className="grid items-start gap-6 lg:grid-cols-12 lg:gap-8"><div className="space-y-6 lg:col-span-8">
      <Panel className="p-5 sm:p-6"><div className="mb-2 flex flex-wrap items-center justify-between gap-2"><label htmlFor="target-role" className="flex items-center gap-2 text-sm font-semibold">{t("targetRole")}<span className="rounded bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">{t("required")}</span></label><span className="text-[11px] text-on-surface-variant">{t("roleHint")}</span></div><div className="relative"><Search aria-hidden className="absolute left-3 top-1/2 size-[18px] -translate-y-1/2 text-outline-variant" /><input id="target-role" list="role-suggestions" autoComplete="organization-title" placeholder={t("rolePlaceholder")} {...form.register("role")} className="auth-input pl-10 pr-10" /><datalist id="role-suggestions">{roleSuggestions.map((suggestion) => <option key={suggestion} value={suggestion} />)}</datalist><button type="button" aria-label={t("removeFile")} onClick={() => { form.setValue("role", ""); saveConfig({ role: "" }); }} className="absolute right-1 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-lg text-outline hover:bg-surface-container-high hover:text-on-surface"><X aria-hidden className="size-4" /></button></div><div className="mt-4"><span className="mr-2 text-[11px] font-medium text-on-surface-variant">{t("popularRoles")}:</span><div className="mt-2 flex flex-wrap gap-2">{roleSuggestions.map((suggestion) => <button key={suggestion} type="button" onClick={() => { form.setValue("role", suggestion, { shouldDirty: true }); saveConfig({ role: suggestion }); setValidationError(""); }} className={`soft-transition rounded-full px-3 py-1.5 text-xs ${role === suggestion ? "bg-primary text-white" : "bg-surface-container-high text-on-surface hover:bg-surface-container-highest"}`}>{suggestion}</button>)}</div></div>{validationError === "role" && <p role="alert" className="mt-2 text-xs text-error">{t("targetRole")} · {t("required")}</p>}</Panel>
      <Panel className="p-5 sm:p-6"><div className="flex flex-wrap items-start justify-between gap-4"><div><h2 className="flex items-center gap-2 text-sm font-semibold">{t("cvTitle")}<span className="rounded bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">{t("required")}</span></h2><p className="mt-1 max-w-xl text-xs leading-5 text-on-surface-variant">{t("cvHelp")}</p></div>{cv && <span className="inline-flex items-center gap-1.5 rounded-full bg-tertiary/10 px-3 py-1 text-[10px] font-semibold text-tertiary"><span className="size-1.5 rounded-full bg-tertiary" />{t("cvReady")}</span>}</div>
        {!cv ? <div onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={onDrop} className={`mt-5 flex min-h-44 flex-col items-center justify-center rounded-xl border border-dashed px-4 py-6 text-center transition-colors ${dragging ? "border-primary bg-[#eff3ff]" : fileError ? "border-error/50 bg-error/5" : "border-outline-variant bg-surface-container-low/65 hover:border-primary/50"}`}><span className="grid size-12 place-items-center rounded-xl bg-white text-primary shadow-sm">{uploading ? <LoaderCircle aria-hidden className="size-5 animate-spin" /> : <FileUp aria-hidden className="size-5" />}</span><p className="mt-3 text-sm font-semibold">{uploading ? t("cvProcessing") : t("dropCv")}</p><p className="mt-1 text-[11px] text-on-surface-variant">PDF · DOCX · 10 MB</p><Button className="mt-4" variant="secondary" size="sm" disabled={uploading} onClick={() => inputRef.current?.click()} icon={<Upload aria-hidden className="size-4" />}>{t("uploadCv")}</Button><input ref={inputRef} type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={onFileInput} className="sr-only" aria-label={t("uploadCv")} /></div> : <div className="mt-5 rounded-xl bg-surface-container-low p-4"><div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div className="flex min-w-0 items-center gap-3"><span className="grid size-12 shrink-0 place-items-center rounded-lg bg-white text-primary shadow-sm"><FileText aria-hidden className="size-6" /></span><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><span className="max-w-[260px] truncate text-sm font-semibold">{cv.name}</span><span className="inline-flex items-center gap-1 rounded bg-tertiary-fixed-dim/30 px-2 py-0.5 text-[10px] font-semibold text-tertiary"><Check aria-hidden className="size-3" />{t("cvReady")}</span></div><p className="mt-1 text-[11px] text-on-surface-variant">{(cv.sizeBytes / 1024 / 1024).toFixed(1)} MB · {cv.mimeType.includes("pdf") ? "PDF" : "DOCX"} · {t("cvPrivacyNotice")}</p></div></div><div className="flex flex-wrap gap-2 sm:justify-end"><Button variant="secondary" size="sm" onClick={() => setPreviewOpen(true)} icon={<FileText aria-hidden className="size-4" />}>{t("previewFile")}</Button><Button variant="secondary" size="sm" onClick={() => inputRef.current?.click()} icon={<Upload aria-hidden className="size-4" />}>{t("replaceFile")}</Button><Button variant="ghost" size="sm" onClick={removeCv} icon={<Trash2 aria-hidden className="size-4" />}>{t("removeFile")}</Button><input ref={inputRef} type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={onFileInput} className="sr-only" aria-label={t("replaceFile")} /></div></div></div>}<p className="mt-3 text-[11px] leading-5 text-on-surface-variant">{t("cvPrivacyNotice")}</p>{fileError && <p role="alert" className="mt-3 flex items-center gap-2 text-xs text-error"><CircleAlert aria-hidden className="size-4" />{fileError}</p>}{validationError === "cv" && !fileError && !cv && <p role="alert" className="mt-3 text-xs text-error">{t("cvTitle")} · {t("required")}</p>}</Panel>
        <Panel className="p-5 sm:p-6"><div className="flex flex-wrap items-start justify-between gap-4"><div><h2 className="flex items-center gap-2 text-sm font-semibold">{t("jdTitle")}<span className="rounded bg-surface-container-high px-2 py-0.5 text-[10px] font-medium text-on-surface-variant">{t("jdOptional")}</span></h2><p className="mt-1 text-xs text-on-surface-variant">{t("jdHelp")}</p></div><span className="text-[11px] text-on-surface-variant">{jobDescription.length.toLocaleString()} / 20,000</span></div><textarea id="job-description" rows={5} maxLength={20_000} placeholder={t("jdPlaceholder")} {...form.register("jobDescription")} className="auth-input mt-4 resize-y bg-surface-container-low leading-6 focus:bg-white" /></Panel>
      <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between"><Button variant="secondary" onClick={back}>{t("back")}</Button><Button onClick={() => void advance()} icon={<ArrowRight aria-hidden className="size-4" />}>{t("next")}</Button></div>
    </div><SummaryCard role={role} cv={cv} language={language} level={level} type={type} duration={duration} labels={{ level: levelLabel, type: typeLabel }} /></div></>}
    {step === 1 && <><SectionHeading title={t("interviewPreferences")} description={t("preferenceSubtitle")} /><div className="grid items-start gap-6 lg:grid-cols-12 lg:gap-8"><div className="space-y-6 lg:col-span-8"><Panel className="p-5 sm:p-6"><h2 className="mb-4 text-sm font-semibold">{t("level")}</h2><div className="grid gap-3 sm:grid-cols-2">{experienceLevels.map((value) => <ChoiceCard key={value} selected={level === value} title={levelLabel[value]} onClick={() => setPreference("level", value)} icon={<BriefcaseBusiness aria-hidden className="size-5" />} />)}</div></Panel><Panel className="p-5 sm:p-6"><h2 className="mb-4 text-sm font-semibold">{t("interviewType")}</h2><div className="grid gap-3">{interviewTypes.map((value) => <button key={value} type="button" aria-pressed={type === value} onClick={() => setPreference("type", value)} className={`soft-transition flex min-h-[82px] items-center gap-4 rounded-xl border p-4 text-left ${type === value ? "border-primary bg-[#f2f5ff] ring-1 ring-primary/20" : "border-outline-variant/55 bg-white hover:border-primary/35 hover:bg-surface-container-low/50"}`}><span className={`grid size-10 shrink-0 place-items-center rounded-lg ${type === value ? "bg-primary text-white" : "bg-surface-container text-primary"}`}><FileText aria-hidden className="size-5" /></span><span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{typeLabel[value]}</span><span className="mt-1 block text-xs leading-5 text-on-surface-variant">{typeDescription[value]}</span></span><span className={`grid size-5 place-items-center rounded-full border ${type === value ? "border-primary bg-primary text-white" : "border-outline-variant"}`}>{type === value && <Check aria-hidden className="size-3.5" />}</span></button>)}</div></Panel><div className="grid gap-6 sm:grid-cols-2"><Panel className="p-5"><h2 className="mb-3 text-sm font-semibold">{t("interviewLanguage")}</h2><div className="grid grid-cols-2 gap-2">{(["vi", "en"] as const).map((value) => <button key={value} type="button" aria-pressed={language === value} onClick={() => setPreference("language", value)} className={`soft-transition min-h-11 rounded-lg border text-sm font-semibold ${language === value ? "border-primary bg-[#f2f5ff] text-primary" : "border-outline-variant/55 hover:bg-surface-container-low"}`}>{value === "vi" ? t("vietnamese") : t("english")}</button>)}</div></Panel><Panel className="p-5"><h2 className="mb-3 text-sm font-semibold">{t("duration")}</h2><div className="grid grid-cols-3 gap-2">{interviewDurations.map((value) => <button key={value} type="button" aria-pressed={duration === value} onClick={() => setPreference("duration", value)} className={`soft-transition min-h-11 rounded-lg border px-2 text-xs font-semibold ${duration === value ? "border-primary bg-[#f2f5ff] text-primary" : "border-outline-variant/55 hover:bg-surface-container-low"}`}>{value} {language === "vi" ? "phút" : "min"}</button>)}</div></Panel></div><div className="flex items-center justify-between"><Button variant="secondary" onClick={back}>{t("back")}</Button><Button onClick={() => void advance()} icon={<ArrowRight aria-hidden className="size-4" />}>{t("next")}</Button></div></div><SummaryCard role={role} cv={cv} language={language} level={level} type={type} duration={duration} labels={{ level: levelLabel, type: typeLabel }} /></div></>}
    {step === 2 && <><SectionHeading title={t("reviewTitle")} description={t("reviewBody")} /><div className="mx-auto max-w-[900px]"><Panel className="overflow-hidden"><div className="flex items-center justify-between bg-surface-container-low p-5 sm:p-6"><div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-lg bg-primary text-white"><ShieldCheck aria-hidden className="size-5" /></span><div><h2 className="font-semibold">{t("summaryTitle")}</h2><p className="text-xs text-on-surface-variant">{t("summaryReady")}</p></div></div></div><div className="grid gap-4 p-5 sm:grid-cols-2 sm:p-6"><ReviewItem label={t("targetRole")} value={role} /><ReviewItem label={t("cvTitle")} value={cv?.name ?? "—"} /><ReviewItem label={t("level")} value={levelLabel[level]} /><ReviewItem label={t("interviewType")} value={typeLabel[type]} /><ReviewItem label={t("interviewLanguage")} value={language === "vi" ? t("vietnamese") : t("english")} /><ReviewItem label={t("duration")} value={`${duration} ${language === "vi" ? "phút" : "minutes"}`} /><div className="rounded-xl bg-surface-container-low p-4 sm:col-span-2"><p className="text-[11px] font-semibold text-on-surface-variant">{t("jdTitle")}</p><p className="mt-1 line-clamp-3 text-sm text-on-surface">{jobDescription || "—"}</p></div></div><div className="flex flex-col-reverse gap-3 border-t border-outline-variant/30 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"><Button variant="secondary" onClick={back}>{t("back")}</Button><Button onClick={() => void advance()} icon={<ArrowRight aria-hidden className="size-4" />}>{t("deviceTitle")}</Button></div></Panel></div></>}
    {previewOpen && <PreviewDialog file={previewFile} metadata={cv} onClose={() => setPreviewOpen(false)} />}
  </main>;
}

function ChoiceCard({ selected, title, icon, onClick }: { selected: boolean; title: string; icon: React.ReactNode; onClick: () => void }) {
  return <button type="button" aria-pressed={selected} onClick={onClick} className={`soft-transition flex min-h-[76px] items-center gap-3 rounded-xl border p-4 text-left ${selected ? "border-primary bg-[#f2f5ff] text-primary ring-1 ring-primary/20" : "border-outline-variant/55 text-on-surface hover:border-primary/35 hover:bg-surface-container-low/50"}`}><span className="grid size-10 shrink-0 place-items-center rounded-lg bg-surface-container-low">{icon}</span><span className="flex-1 text-sm font-semibold">{title}</span><span className={`grid size-5 place-items-center rounded-full border ${selected ? "border-primary bg-primary text-white" : "border-outline-variant"}`}>{selected && <Check aria-hidden className="size-3.5" />}</span></button>;
}

function SummaryCard({ role, cv, language, level, type, duration, labels }: { role: string; cv: CvDocument | null; language: "vi" | "en"; level: ExperienceLevel; type: InterviewType; duration: InterviewDuration; labels: { level: Record<ExperienceLevel, string>; type: Record<InterviewType, string> } }) {
  const t = useCopy();
  return <Panel className="overflow-hidden lg:sticky lg:top-24 lg:col-span-4"><div className="flex items-center justify-between bg-surface-container-low p-5"><div className="flex items-center gap-3"><span className="grid size-9 place-items-center rounded-lg bg-primary text-white"><ShieldCheck aria-hidden className="size-[18px]" /></span><div><h2 className="text-sm font-semibold">{t("summaryTitle")}</h2><p className="text-[11px] text-on-surface-variant">{t("summaryHint")}</p></div></div></div><div className="space-y-3 p-5"><SummaryItem label={t("targetRole")} value={role || "—"} /><SummaryItem label={t("cvTitle")} value={cv?.name ?? "—"} /><SummaryItem label={t("level")} value={labels.level[level]} /><SummaryItem label={t("interviewType")} value={labels.type[type]} /><SummaryItem label={t("interviewLanguage")} value={language === "vi" ? t("vietnamese") : t("english")} /><SummaryItem label={t("duration")} value={`${duration} ${language === "vi" ? "phút" : "minutes"}`} /></div></Panel>;
}

function SummaryItem({ label, value }: { label: string; value: string }) {
  return <div className="rounded-lg bg-surface-container-low p-3"><p className="text-[10px] font-semibold text-on-surface-variant">{label}</p><p className="mt-1 truncate text-xs font-semibold text-on-surface">{value}</p></div>;
}

function ReviewItem({ label, value }: { label: string; value: string }) {
  return <div className="rounded-xl bg-surface-container-low p-4"><p className="text-[11px] font-semibold text-on-surface-variant">{label}</p><p className="mt-1 break-words text-sm font-semibold">{value}</p></div>;
}

function PreviewDialog({ file, metadata, onClose }: { file: File | null; metadata: CvDocument | null; onClose: () => void }) {
  const t = useCopy();
  const [url, setUrl] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    const objectUrl = file && metadata?.mimeType === "application/pdf" ? URL.createObjectURL(file) : null;
    setUrl(objectUrl);
    return () => { if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [file, metadata?.mimeType]);
  return <dialog ref={dialogRef} onClose={onClose} className="dialog-panel m-auto rounded-2xl border-0 bg-white p-0 shadow-2xl backdrop:bg-on-surface/35"><div className="flex items-center justify-between border-b border-outline-variant/30 px-5 py-4"><div className="flex items-center gap-3"><span className="grid size-9 place-items-center rounded-lg bg-surface-container text-primary"><FileText aria-hidden className="size-5" /></span><div><h2 className="text-sm font-semibold">{t("previewFile")}</h2><p className="max-w-[250px] truncate text-[11px] text-on-surface-variant">{metadata?.name}</p></div></div><button type="button" aria-label={t("close")} onClick={onClose} className="grid size-9 place-items-center rounded-lg hover:bg-surface-container-low"><X aria-hidden className="size-4" /></button></div><div className="p-4">{url ? <iframe title={metadata?.name ?? "CV preview"} src={url} className="h-[60dvh] w-full rounded-lg bg-surface-container-low" /> : <div className="grid min-h-48 place-items-center rounded-xl bg-surface-container-low p-6 text-center"><div><FileText aria-hidden className="mx-auto size-8 text-primary" /><p className="mt-3 text-sm font-semibold">{metadata?.name}</p><p className="mt-1 text-xs text-on-surface-variant">DOCX preview is not available.</p></div></div>}<p className="mt-3 text-[11px] leading-5 text-on-surface-variant">{t("cvPrivacyNotice")}</p><Button className="mt-4 w-full" variant="secondary" onClick={onClose}>{t("close")}</Button></div></dialog>;
}
