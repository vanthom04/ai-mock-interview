"use client";

import { useState, type FormEvent } from "react";
import { ArrowRight, UserRound } from "lucide-react";
import type { InterviewRole, UserProfile } from "@mock-interview/contracts";
import { ROLE_LABELS, interviewRoles } from "@/features/interview-session/domain/models";
import { validateProfileInput } from "@/features/interview-session/domain/validation";
import { upsertUserProfile } from "../services/setup-api";
import { useCopy } from "@/shared/i18n/use-copy";
import { Button } from "@/shared/ui/button";
import { Panel } from "@/shared/ui/panel";
import { SectionHeading } from "@/shared/components/section-heading";

export function ProfileSetupForm({
  initialName,
  initialRole,
  onSaved,
  onBack,
}: {
  initialName: string;
  initialRole: InterviewRole;
  onSaved: (profile: UserProfile) => void;
  onBack: () => void;
}) {
  const t = useCopy();
  const [fullName, setFullName] = useState(initialName);
  const [targetRole, setTargetRole] = useState<InterviewRole>(initialRole);
  const [experienceYears, setExperienceYears] = useState("0");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    const parsedYears = Number(experienceYears);
    const checked = validateProfileInput({
      fullName,
      targetRole,
      experienceYears: Number.isNaN(parsedYears) ? -1 : parsedYears,
    });
    if (!checked.ok) {
      setFormError(
        checked.field === "experienceYears" ? t("profileExperienceError") : t("profileNameError"),
      );
      return;
    }
    setSaving(true);
    try {
      const saved = await upsertUserProfile(checked.data);
      onSaved(saved);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : t("profileSaveFailed"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="page-enter page-shell px-4 pb-14 pt-7 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-xl">
        <SectionHeading title={t("profileSetupTitle")} description={t("profileSetupSubtitle")} />
        <Panel className="p-6">
          <form className="space-y-5" noValidate onSubmit={(event) => void onSubmit(event)}>
            <label className="block">
              <span className="mb-1.5 flex items-center gap-2 text-xs font-semibold text-on-surface">
                <UserRound aria-hidden className="size-4 text-outline" />
                {t("profileFullName")}
              </span>
              <input
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                placeholder={t("namePlaceholder")}
                maxLength={100}
                className="auth-input"
              />
            </label>

            <div>
              <span className="mb-2 block text-xs font-semibold text-on-surface">{t("profileTargetRole")}</span>
              <div className="grid grid-cols-3 gap-2">
                {interviewRoles.map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={targetRole === value}
                    onClick={() => setTargetRole(value)}
                    className={`soft-transition min-h-11 rounded-lg border text-sm font-semibold ${
                      targetRole === value
                        ? "border-primary bg-[#f2f5ff] text-primary"
                        : "border-outline-variant/55 hover:bg-surface-container-low"
                    }`}
                  >
                    {ROLE_LABELS[value]}
                  </button>
                ))}
              </div>
            </div>

            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-on-surface">{t("profileExperienceYears")}</span>
              <input
                type="number"
                min={0}
                max={50}
                step={1}
                value={experienceYears}
                onChange={(event) => setExperienceYears(event.target.value)}
                className="auth-input"
              />
            </label>

            {formError && (
              <p role="alert" className="rounded-lg bg-error/5 px-3 py-2 text-xs text-error">
                {formError}
              </p>
            )}

            <div className="flex items-center justify-between pt-2">
              <Button type="button" variant="secondary" onClick={onBack}>
                {t("back")}
              </Button>
              <Button type="submit" busy={saving} icon={<ArrowRight aria-hidden className="size-4" />}>
                {t("profileSaveContinue")}
              </Button>
            </div>
          </form>
        </Panel>
      </div>
    </main>
  );
}
