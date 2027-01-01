"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import {
  ArrowRight,
  BriefcaseBusiness,
  Check,
  CircleAlert,
  FileText,
  FileUp,
  LoaderCircle,
  ShieldCheck,
  Trash2,
  Upload,
} from "lucide-react";
import type { CvListItem, InterviewRole } from "@mock-interview/contracts";
import {
  ROLE_LABELS,
  defaultInterviewConfig,
  experienceLevels,
  formatRoleLabel,
  interviewDurations,
  interviewRoles,
  interviewTypes,
  type CvDocument,
  type ExperienceLevel,
  type InterviewDuration,
  type InterviewLanguage,
  type InterviewType,
} from "@/features/interview-session/domain/models";
import { validateInterviewConfig } from "@/features/interview-session/domain/validation";
import {
  createInterview,
  createJobDescription,
  deleteCv,
  getCv,
  getUserProfile,
  listCvs,
  uploadCv,
  validateCvFile,
} from "../services/setup-api";
import { ProfileSetupForm } from "./profile-setup-form";
import { useAppStore } from "@/features/app-shell/model/app-store";
import { useAuthStore } from "@/features/auth/model/auth-store";
import { ApiError } from "@/shared/api/api-client";
import { useCopy } from "@/shared/i18n/use-copy";
import { Button } from "@/shared/ui/button";
import { Panel } from "@/shared/ui/panel";
import { SectionHeading } from "@/shared/components/section-heading";

const CV_POLL_INTERVAL_MS = 2_000;
const MAX_CV_POLL_ERRORS = 5;

function toCvDocument(cv: CvListItem): CvDocument {
  return {
    id: cv.id,
    originalFileName: cv.originalFileName,
    fileType: cv.fileType,
    fileSizeBytes: cv.fileSizeBytes,
    parseStatus: cv.parseStatus,
    parseErrorCode: cv.parseErrorCode,
    createdAt: cv.createdAt,
  };
}

function isProfileRequiredError(error: unknown) {
  return error instanceof ApiError && error.status === 409 && error.code === "PROFILE_REQUIRED";
}

export function SetupWizard() {
  const t = useCopy();
  const router = useRouter();
  const authUser = useAuthStore((state) => state.user);
  const config = useAppStore((state) => state.config);
  const step = useAppStore((state) => state.setupStep);
  const setStep = useAppStore((state) => state.setSetupStep);
  const saveConfig = useAppStore((state) => state.updateConfig);
  const inputRef = useRef<HTMLInputElement>(null);

  const [profileState, setProfileState] = useState<"loading" | "missing" | "ready" | "error">("loading");
  const [profileReload, setProfileReload] = useState(0);

  const [savedCvs, setSavedCvs] = useState<CvDocument[]>([]);
  const [uploading, setUploading] = useState(false);
  const [deletingCvId, setDeletingCvId] = useState<string | null>(null);
  const [fileError, setFileError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [validationError, setValidationError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  const role = config.role;
  const cv = config.cv;
  const cvId = cv?.id;
  const cvStatus = cv?.parseStatus;
  const language = config.language;
  const level = config.level;
  const type = config.type;
  const duration = config.duration;
  const jobDescription = config.jobDescription;

  useEffect(() => {
    const controller = new AbortController();
    getUserProfile(controller.signal)
      .then((profile) => {
        if (controller.signal.aborted) return;
        if (!profile) {
          setProfileState("missing");
          return;
        }
        setProfileState("ready");
        const currentRole = useAppStore.getState().config.role;
        if (currentRole === defaultInterviewConfig.role && profile.targetRole !== currentRole) {
          saveConfig({ role: profile.targetRole });
        }
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setProfileState("error");
      });
    return () => controller.abort();
  }, [profileReload, saveConfig]);

  useEffect(() => {
    if (profileState !== "ready") return;
    const controller = new AbortController();
    listCvs(controller.signal)
      .then((items) => {
        if (controller.signal.aborted) return;
        const docs = items.map(toCvDocument);
        setSavedCvs(docs);
        const currentCv = useAppStore.getState().config.cv;
        if (currentCv) {
          const fresh = docs.find((item) => item.id === currentCv.id);
          if (fresh) saveConfig({ cv: fresh });
        }
      })
      .catch(() => {
        /* Saved CV list is a convenience; user can still upload a new CV. */
      });
    return () => controller.abort();
  }, [profileState, saveConfig]);

  useEffect(() => {
    if (profileState !== "ready" || !cvId || cvStatus !== "PROCESSING") return;
    let active = true;
    let timerId = 0;
    let failures = 0;
    const controller = new AbortController();

    const poll = async () => {
      try {
        const latest = toCvDocument(await getCv(cvId, controller.signal));
        if (!active) return;
        failures = 0;
        saveConfig({ cv: latest });
        setSavedCvs((list) => [latest, ...list.filter((item) => item.id !== latest.id)]);
        if (latest.parseStatus === "PROCESSING") {
          timerId = window.setTimeout(() => void poll(), CV_POLL_INTERVAL_MS);
        }
      } catch (error) {
        if (!active) return;
        failures += 1;
        if ((error instanceof ApiError && error.status === 404) || failures >= MAX_CV_POLL_ERRORS) {
          setFileError(t("cvErrorParse"));
          return;
        }
        timerId = window.setTimeout(() => void poll(), CV_POLL_INTERVAL_MS);
      }
    };

    timerId = window.setTimeout(() => void poll(), CV_POLL_INTERVAL_MS);
    return () => {
      active = false;
      window.clearTimeout(timerId);
      controller.abort();
    };
  }, [cvId, cvStatus, profileState, saveConfig, t]);

  function cvParseErrorMessage(parseErrorCode: string | null) {
    if (parseErrorCode === "UNSUPPORTED_SCAN") return t("cvErrorScan");
    if (parseErrorCode === "CV_NO_CONTENT") return t("cvErrorNoContent");
    return t("cvErrorParse");
  }

  async function chooseFile(file?: File) {
    if (!file) return;
    setFileError("");
    setValidationError("");
    const localError = validateCvFile(file);
    if (localError === "invalid_type") {
      setFileError(t("cvInvalid"));
      return;
    }
    if (localError === "too_large") {
      setFileError(t("cvErrorTooLarge"));
      return;
    }
    setUploading(true);
    try {
      const created = toCvDocument(await uploadCv(file));
      saveConfig({ cv: created, interviewId: null });
      setSavedCvs((list) => [created, ...list.filter((item) => item.id !== created.id)]);
    } catch (error) {
      if (isProfileRequiredError(error)) {
        setProfileState("missing");
      } else if (error instanceof ApiError && error.status === 413) {
        setFileError(t("cvErrorTooLarge"));
      } else if (error instanceof ApiError && error.code === "CV_INVALID_TYPE") {
        setFileError(t("cvInvalid"));
      } else {
        setFileError(error instanceof Error ? error.message : t("cvErrorUpload"));
      }
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  function onFileInput(event: ChangeEvent<HTMLInputElement>) {
    void chooseFile(event.target.files?.[0]);
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    void chooseFile(event.dataTransfer.files?.[0]);
  }

  async function removeCv(target: CvDocument) {
    setFileError("");
    setDeletingCvId(target.id);
    try {
      await deleteCv(target.id);
      setSavedCvs((list) => list.filter((item) => item.id !== target.id));
      if (cv?.id === target.id) {
        saveConfig({ cv: null, interviewId: null });
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setFileError(t("cvErrorDeleteConflict"));
      } else {
        setFileError(error instanceof Error ? error.message : t("cvErrorUpload"));
      }
    } finally {
      setDeletingCvId(null);
    }
  }

  function selectCv(item: CvDocument) {
    setFileError("");
    setValidationError("");
    saveConfig({ cv: item, interviewId: null });
  }

  function setPreference<K extends "role" | "level" | "type" | "language" | "duration" | "jobDescription">(
    key: K,
    value: (typeof config)[K],
  ) {
    setValidationError("");
    setSubmitError("");
    saveConfig({ [key]: value, interviewId: null });
  }

  async function advance() {
    setValidationError("");
    setSubmitError("");
    if (step === 0) {
      if (!cv) {
        setValidationError("cv");
        return;
      }
      if (cv.parseStatus !== "READY") {
        setValidationError("cvNotReady");
        return;
      }
      setStep(1);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (step === 1) {
      setStep(2);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    const checked = validateInterviewConfig(config);
    if (!checked.ok) {
      setValidationError(checked.field);
      setStep(checked.field === "preferences" ? 1 : 0);
      return;
    }
    if (!cv) return;
    setSubmitting(true);
    try {
      let jdId: string | undefined;
      const trimmedJd = jobDescription.trim();
      if (trimmedJd.length > 0) {
        const createdJd = await createJobDescription({ rawText: trimmedJd });
        jdId = createdJd.id;
      }
      const interview = await createInterview({
        cvId: cv.id,
        ...(jdId ? { jdId } : {}),
        role,
        level,
        interviewType: type,
        durationMinutes: duration,
        language,
      });
      saveConfig({ interviewId: interview.id });
      router.push(`/app/interviews/device-check?interviewId=${encodeURIComponent(interview.id)}`);
    } catch (error) {
      if (isProfileRequiredError(error)) {
        setProfileState("missing");
        setStep(0);
      } else if (error instanceof ApiError && error.code === "CV_PARSE_FAILED") {
        setSubmitError(t("cvErrorParse"));
      } else {
        setSubmitError(error instanceof Error ? error.message : t("setupCreateFailed"));
      }
    } finally {
      setSubmitting(false);
    }
  }

  function back() {
    setSubmitError("");
    if (step > 0) setStep((step - 1) as 0 | 1 | 2);
    else router.push("/app");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const levelLabel: Record<ExperienceLevel, string> = {
    FRESHER: t("levelFresher"),
    JUNIOR: t("levelJunior"),
    MIDDLE: t("levelMid"),
    SENIOR: t("levelSenior"),
  };
  const typeLabel: Record<InterviewType, string> = {
    TECHNICAL: t("typeProfessional"),
    BEHAVIORAL: t("typeBehavioral"),
    MIXED: t("typeComprehensive"),
  };
  const typeDescription: Record<InterviewType, string> = {
    TECHNICAL: t("typeProfessionalBody"),
    BEHAVIORAL: t("typeBehavioralBody"),
    MIXED: t("typeComprehensiveBody"),
  };

  if (profileState === "loading") {
    return (
      <main className="page-enter page-shell px-4 pb-14 pt-7 sm:px-6 lg:px-8">
        <div role="status" className="flex items-center gap-3 text-sm text-on-surface-variant">
          <LoaderCircle aria-hidden className="size-4 animate-spin text-primary" />
          <span>{t("loading")}</span>
        </div>
      </main>
    );
  }

  if (profileState === "error") {
    return (
      <main className="page-enter page-shell px-4 pb-14 pt-7 sm:px-6 lg:px-8">
        <Panel className="mx-auto max-w-lg p-6">
          <p role="alert" className="text-sm text-error">
            {t("profileLoadFailed")}
          </p>
          <Button
            className="mt-4"
            variant="secondary"
            onClick={() => {
              setProfileState("loading");
              setProfileReload((count) => count + 1);
            }}
          >
            {t("retry")}
          </Button>
        </Panel>
      </main>
    );
  }

  if (profileState === "missing") {
    return (
      <ProfileSetupForm
        initialName={authUser?.displayName ?? ""}
        initialRole={role}
        onSaved={(saved) => {
          saveConfig({ role: saved.targetRole });
          setProfileState("ready");
        }}
        onBack={() => router.push("/app")}
      />
    );
  }

  return (
    <main className="page-enter page-shell px-4 pb-14 pt-7 sm:px-6 lg:px-8">
      {step === 0 && (
        <>
          <SectionHeading title={t("setupTitle")} description={t("setupSubtitle")} />
          <div className="grid items-start gap-6 lg:grid-cols-12 lg:gap-8">
            <div className="space-y-6 lg:col-span-8">
              <Panel className="p-5 sm:p-6">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-sm font-semibold">
                    {t("targetRole")}
                    <span className="rounded bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                      {t("required")}
                    </span>
                  </h2>
                  <span className="text-[11px] text-on-surface-variant">{t("roleHint")}</span>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  {interviewRoles.map((value) => (
                    <ChoiceCard
                      key={value}
                      selected={role === value}
                      title={ROLE_LABELS[value]}
                      onClick={() => setPreference("role", value)}
                      icon={<BriefcaseBusiness aria-hidden className="size-5" />}
                    />
                  ))}
                </div>
              </Panel>

              <Panel className="p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h2 className="flex items-center gap-2 text-sm font-semibold">
                      {t("cvTitle")}
                      <span className="rounded bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                        {t("required")}
                      </span>
                    </h2>
                    <p className="mt-1 max-w-xl text-xs leading-5 text-on-surface-variant">{t("cvHelp")}</p>
                  </div>
                  {cv?.parseStatus === "READY" && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-tertiary/10 px-3 py-1 text-[10px] font-semibold text-tertiary">
                      <span className="size-1.5 rounded-full bg-tertiary" />
                      {t("cvReady")}
                    </span>
                  )}
                  {cv?.parseStatus === "PROCESSING" && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-[10px] font-semibold text-primary">
                      <LoaderCircle aria-hidden className="size-3 animate-spin" />
                      {t("cvParsing")}
                    </span>
                  )}
                  {cv?.parseStatus === "FAILED" && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-error/10 px-3 py-1 text-[10px] font-semibold text-error">
                      <CircleAlert aria-hidden className="size-3" />
                      {t("cvFailed")}
                    </span>
                  )}
                </div>

                {!cv ? (
                  <div
                    onDragOver={(event) => {
                      event.preventDefault();
                      setDragging(true);
                    }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={onDrop}
                    className={`mt-5 flex min-h-44 flex-col items-center justify-center rounded-xl border border-dashed px-4 py-6 text-center transition-colors ${
                      dragging
                        ? "border-primary bg-[#eff3ff]"
                        : fileError
                          ? "border-error/50 bg-error/5"
                          : "border-outline-variant bg-surface-container-low/65 hover:border-primary/50"
                    }`}
                  >
                    <span className="grid size-12 place-items-center rounded-xl bg-white text-primary shadow-sm">
                      {uploading ? (
                        <LoaderCircle aria-hidden className="size-5 animate-spin" />
                      ) : (
                        <FileUp aria-hidden className="size-5" />
                      )}
                    </span>
                    <p className="mt-3 text-sm font-semibold">{uploading ? t("cvProcessing") : t("dropCv")}</p>
                    <p className="mt-1 text-[11px] text-on-surface-variant">PDF · DOCX · 5 MB</p>
                    <Button
                      className="mt-4"
                      variant="secondary"
                      size="sm"
                      disabled={uploading}
                      onClick={() => inputRef.current?.click()}
                      icon={<Upload aria-hidden className="size-4" />}
                    >
                      {t("uploadCv")}
                    </Button>
                    <input
                      ref={inputRef}
                      type="file"
                      accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                      onChange={onFileInput}
                      className="sr-only"
                      aria-label={t("uploadCv")}
                    />
                  </div>
                ) : (
                  <div className="mt-5 rounded-xl bg-surface-container-low p-4">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="grid size-12 shrink-0 place-items-center rounded-lg bg-white text-primary shadow-sm">
                          {cv.parseStatus === "PROCESSING" ? (
                            <LoaderCircle aria-hidden className="size-6 animate-spin" />
                          ) : (
                            <FileText aria-hidden className="size-6" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="max-w-[260px] truncate text-sm font-semibold">{cv.originalFileName}</span>
                            {cv.parseStatus === "READY" && (
                              <span className="inline-flex items-center gap-1 rounded bg-tertiary-fixed-dim/30 px-2 py-0.5 text-[10px] font-semibold text-tertiary">
                                <Check aria-hidden className="size-3" />
                                {t("cvReady")}
                              </span>
                            )}
                            {cv.parseStatus === "PROCESSING" && (
                              <span className="inline-flex items-center gap-1 rounded bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                                {t("cvParsing")}
                              </span>
                            )}
                            {cv.parseStatus === "FAILED" && (
                              <span className="inline-flex items-center gap-1 rounded bg-error/10 px-2 py-0.5 text-[10px] font-semibold text-error">
                                {t("cvFailed")}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-[11px] text-on-surface-variant">
                            {(cv.fileSizeBytes / 1024 / 1024).toFixed(2)} MB · {cv.fileType}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2 sm:justify-end">
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={uploading}
                          onClick={() => inputRef.current?.click()}
                          icon={<Upload aria-hidden className="size-4" />}
                        >
                          {t("replaceFile")}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          busy={deletingCvId === cv.id}
                          onClick={() => void removeCv(cv)}
                          icon={<Trash2 aria-hidden className="size-4" />}
                        >
                          {t("removeFile")}
                        </Button>
                        <input
                          ref={inputRef}
                          type="file"
                          accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                          onChange={onFileInput}
                          className="sr-only"
                          aria-label={t("replaceFile")}
                        />
                      </div>
                    </div>
                    {cv.parseStatus === "FAILED" && (
                      <p role="alert" className="mt-3 flex items-start gap-2 rounded-lg bg-error/5 p-3 text-xs text-error">
                        <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
                        <span>{cvParseErrorMessage(cv.parseErrorCode)}</span>
                      </p>
                    )}
                  </div>
                )}

                {savedCvs.length > 0 && (
                  <div className="mt-4">
                    <p className="text-[11px] font-semibold text-on-surface-variant">{t("cvSavedList")}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {savedCvs.slice(0, 5).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => selectCv(item)}
                          className={`soft-transition inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs ${
                            cv?.id === item.id
                              ? "bg-primary text-white"
                              : "bg-surface-container-high text-on-surface hover:bg-surface-container-highest"
                          }`}
                        >
                          <FileText aria-hidden className="size-3.5" />
                          <span className="max-w-[180px] truncate">{item.originalFileName}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <p className="mt-3 text-[11px] leading-5 text-on-surface-variant">{t("cvPrivacyNotice")}</p>
                {fileError && (
                  <p role="alert" className="mt-3 flex items-center gap-2 text-xs text-error">
                    <CircleAlert aria-hidden className="size-4 shrink-0" />
                    {fileError}
                  </p>
                )}
                {validationError === "cv" && !fileError && !cv && (
                  <p role="alert" className="mt-3 text-xs text-error">
                    {t("cvTitle")} · {t("required")}
                  </p>
                )}
                {validationError === "cvNotReady" && cv?.parseStatus === "PROCESSING" && (
                  <p role="alert" className="mt-3 text-xs text-error">
                    {t("cvWaitReady")}
                  </p>
                )}
              </Panel>

              <Panel className="p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h2 className="flex items-center gap-2 text-sm font-semibold">
                      {t("jdTitle")}
                      <span className="rounded bg-surface-container-high px-2 py-0.5 text-[10px] font-medium text-on-surface-variant">
                        {t("jdOptional")}
                      </span>
                    </h2>
                    <p className="mt-1 text-xs text-on-surface-variant">{t("jdHelp")}</p>
                  </div>
                  <span className="text-[11px] text-on-surface-variant">{jobDescription.length.toLocaleString()} / 20,000</span>
                </div>
                <textarea
                  id="job-description"
                  rows={5}
                  maxLength={20_000}
                  value={jobDescription}
                  onChange={(event) => setPreference("jobDescription", event.target.value)}
                  placeholder={t("jdPlaceholder")}
                  className="auth-input mt-4 resize-y bg-surface-container-low leading-6 focus:bg-white"
                />
              </Panel>

              <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
                <Button variant="secondary" onClick={back}>
                  {t("back")}
                </Button>
                <Button onClick={() => void advance()} icon={<ArrowRight aria-hidden className="size-4" />}>
                  {t("next")}
                </Button>
              </div>
            </div>
            <SummaryCard
              role={role}
              cv={cv}
              language={language}
              level={level}
              type={type}
              duration={duration}
              labels={{ level: levelLabel, type: typeLabel }}
            />
          </div>
        </>
      )}

      {step === 1 && (
        <>
          <SectionHeading title={t("interviewPreferences")} description={t("preferenceSubtitle")} />
          <div className="grid items-start gap-6 lg:grid-cols-12 lg:gap-8">
            <div className="space-y-6 lg:col-span-8">
              <Panel className="p-5 sm:p-6">
                <h2 className="mb-4 text-sm font-semibold">{t("level")}</h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  {experienceLevels.map((value) => (
                    <ChoiceCard
                      key={value}
                      selected={level === value}
                      title={levelLabel[value]}
                      onClick={() => setPreference("level", value)}
                      icon={<BriefcaseBusiness aria-hidden className="size-5" />}
                    />
                  ))}
                </div>
              </Panel>
              <Panel className="p-5 sm:p-6">
                <h2 className="mb-4 text-sm font-semibold">{t("interviewType")}</h2>
                <div className="grid gap-3">
                  {interviewTypes.map((value) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={type === value}
                      onClick={() => setPreference("type", value)}
                      className={`soft-transition flex min-h-[82px] items-center gap-4 rounded-xl border p-4 text-left ${
                        type === value
                          ? "border-primary bg-[#f2f5ff] ring-1 ring-primary/20"
                          : "border-outline-variant/55 bg-white hover:border-primary/35 hover:bg-surface-container-low/50"
                      }`}
                    >
                      <span
                        className={`grid size-10 shrink-0 place-items-center rounded-lg ${
                          type === value ? "bg-primary text-white" : "bg-surface-container text-primary"
                        }`}
                      >
                        <FileText aria-hidden className="size-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold">{typeLabel[value]}</span>
                        <span className="mt-1 block text-xs leading-5 text-on-surface-variant">
                          {typeDescription[value]}
                        </span>
                      </span>
                      <span
                        className={`grid size-5 place-items-center rounded-full border ${
                          type === value ? "border-primary bg-primary text-white" : "border-outline-variant"
                        }`}
                      >
                        {type === value && <Check aria-hidden className="size-3.5" />}
                      </span>
                    </button>
                  ))}
                </div>
              </Panel>
              <div className="grid gap-6 sm:grid-cols-2">
                <Panel className="p-5">
                  <h2 className="mb-3 text-sm font-semibold">{t("interviewLanguage")}</h2>
                  <div className="grid grid-cols-2 gap-2">
                    {(["vi", "en"] as const).map((value) => (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={language === value}
                        onClick={() => setPreference("language", value)}
                        className={`soft-transition min-h-11 rounded-lg border text-sm font-semibold ${
                          language === value
                            ? "border-primary bg-[#f2f5ff] text-primary"
                            : "border-outline-variant/55 hover:bg-surface-container-low"
                        }`}
                      >
                        {value === "vi" ? t("vietnamese") : t("english")}
                      </button>
                    ))}
                  </div>
                </Panel>
                <Panel className="p-5">
                  <h2 className="mb-3 text-sm font-semibold">{t("duration")}</h2>
                  <div className="grid grid-cols-3 gap-2">
                    {interviewDurations.map((value) => (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={duration === value}
                        onClick={() => setPreference("duration", value)}
                        className={`soft-transition min-h-11 rounded-lg border px-2 text-xs font-semibold ${
                          duration === value
                            ? "border-primary bg-[#f2f5ff] text-primary"
                            : "border-outline-variant/55 hover:bg-surface-container-low"
                        }`}
                      >
                        {value} {language === "vi" ? "phút" : "min"}
                      </button>
                    ))}
                  </div>
                </Panel>
              </div>
              <div className="flex items-center justify-between">
                <Button variant="secondary" onClick={back}>
                  {t("back")}
                </Button>
                <Button onClick={() => void advance()} icon={<ArrowRight aria-hidden className="size-4" />}>
                  {t("next")}
                </Button>
              </div>
            </div>
            <SummaryCard
              role={role}
              cv={cv}
              language={language}
              level={level}
              type={type}
              duration={duration}
              labels={{ level: levelLabel, type: typeLabel }}
            />
          </div>
        </>
      )}

      {step === 2 && (
        <>
          <SectionHeading title={t("reviewTitle")} description={t("reviewBody")} />
          <div className="mx-auto max-w-[900px]">
            <Panel className="overflow-hidden">
              <div className="flex items-center justify-between bg-surface-container-low p-5 sm:p-6">
                <div className="flex items-center gap-3">
                  <span className="grid size-10 place-items-center rounded-lg bg-primary text-white">
                    <ShieldCheck aria-hidden className="size-5" />
                  </span>
                  <div>
                    <h2 className="font-semibold">{t("summaryTitle")}</h2>
                    <p className="text-xs text-on-surface-variant">{t("summaryReady")}</p>
                  </div>
                </div>
              </div>
              <div className="grid gap-4 p-5 sm:grid-cols-2 sm:p-6">
                <ReviewItem label={t("targetRole")} value={formatRoleLabel(role)} />
                <ReviewItem label={t("cvTitle")} value={cv?.originalFileName ?? "—"} />
                <ReviewItem label={t("level")} value={levelLabel[level]} />
                <ReviewItem label={t("interviewType")} value={typeLabel[type]} />
                <ReviewItem label={t("interviewLanguage")} value={language === "vi" ? t("vietnamese") : t("english")} />
                <ReviewItem label={t("duration")} value={`${duration} ${language === "vi" ? "phút" : "minutes"}`} />
                <div className="rounded-xl bg-surface-container-low p-4 sm:col-span-2">
                  <p className="text-[11px] font-semibold text-on-surface-variant">{t("jdTitle")}</p>
                  <p className="mt-1 line-clamp-3 text-sm text-on-surface">{jobDescription || "—"}</p>
                </div>
              </div>
              {submitError && (
                <div className="px-5 pb-4 sm:px-6">
                  <p role="alert" className="rounded-lg bg-error/5 px-3 py-2 text-xs text-error">
                    {submitError}
                  </p>
                </div>
              )}
              <div className="flex flex-col-reverse gap-3 border-t border-outline-variant/30 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
                <Button variant="secondary" disabled={submitting} onClick={back}>
                  {t("back")}
                </Button>
                <Button busy={submitting} onClick={() => void advance()} icon={<ArrowRight aria-hidden className="size-4" />}>
                  {submitting ? t("setupCreatingSession") : t("deviceTitle")}
                </Button>
              </div>
            </Panel>
          </div>
        </>
      )}
    </main>
  );
}

function ChoiceCard({
  selected,
  title,
  icon,
  onClick,
}: {
  selected: boolean;
  title: string;
  icon: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`soft-transition flex min-h-[76px] items-center gap-3 rounded-xl border p-4 text-left ${
        selected
          ? "border-primary bg-[#f2f5ff] text-primary ring-1 ring-primary/20"
          : "border-outline-variant/55 text-on-surface hover:border-primary/35 hover:bg-surface-container-low/50"
      }`}
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-surface-container-low">{icon}</span>
      <span className="flex-1 text-sm font-semibold">{title}</span>
      <span
        className={`grid size-5 place-items-center rounded-full border ${
          selected ? "border-primary bg-primary text-white" : "border-outline-variant"
        }`}
      >
        {selected && <Check aria-hidden className="size-3.5" />}
      </span>
    </button>
  );
}

function SummaryCard({
  role,
  cv,
  language,
  level,
  type,
  duration,
  labels,
}: {
  role: InterviewRole;
  cv: CvDocument | null;
  language: InterviewLanguage;
  level: ExperienceLevel;
  type: InterviewType;
  duration: InterviewDuration;
  labels: { level: Record<ExperienceLevel, string>; type: Record<InterviewType, string> };
}) {
  const t = useCopy();
  return (
    <Panel className="overflow-hidden lg:sticky lg:top-24 lg:col-span-4">
      <div className="flex items-center justify-between bg-surface-container-low p-5">
        <div className="flex items-center gap-3">
          <span className="grid size-9 place-items-center rounded-lg bg-primary text-white">
            <ShieldCheck aria-hidden className="size-[18px]" />
          </span>
          <div>
            <h2 className="text-sm font-semibold">{t("summaryTitle")}</h2>
            <p className="text-[11px] text-on-surface-variant">{t("summaryHint")}</p>
          </div>
        </div>
      </div>
      <div className="space-y-3 p-5">
        <SummaryItem label={t("targetRole")} value={formatRoleLabel(role)} />
        <SummaryItem label={t("cvTitle")} value={cv?.originalFileName ?? "—"} />
        <SummaryItem label={t("level")} value={labels.level[level]} />
        <SummaryItem label={t("interviewType")} value={labels.type[type]} />
        <SummaryItem label={t("interviewLanguage")} value={language === "vi" ? t("vietnamese") : t("english")} />
        <SummaryItem label={t("duration")} value={`${duration} ${language === "vi" ? "phút" : "minutes"}`} />
      </div>
    </Panel>
  );
}

function SummaryItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-surface-container-low p-3">
      <p className="text-[10px] font-semibold text-on-surface-variant">{label}</p>
      <p className="mt-1 truncate text-xs font-semibold text-on-surface">{value}</p>
    </div>
  );
}

function ReviewItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-surface-container-low p-4">
      <p className="text-[11px] font-semibold text-on-surface-variant">{label}</p>
      <p className="mt-1 break-words text-sm font-semibold">{value}</p>
    </div>
  );
}
