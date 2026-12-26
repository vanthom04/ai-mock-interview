import {
  CreateJobDescriptionBodySchema,
  CvListItemSchema,
  InterviewLevelSchema,
  InterviewRoleSchema,
  InterviewTypeSchema,
  LanguageSchema,
  SESSION_DURATIONS_MINUTES,
  UpsertProfileBodySchema,
  type UpsertProfileBody,
} from "@mock-interview/contracts";
import { Type } from "typebox";
import { Value } from "typebox/value";
import type { InterviewConfig } from "./models";

const DurationSchema = Type.Enum([...SESSION_DURATIONS_MINUTES]);

export type InterviewConfigError = "role" | "cv" | "cvNotReady" | "jobDescription" | "preferences";

export function validateInterviewConfig(
  config: Pick<InterviewConfig, "role" | "jobDescription" | "level" | "type" | "language" | "duration" | "cv">,
): { ok: true } | { ok: false; field: InterviewConfigError } {
  if (!Value.Check(InterviewRoleSchema, config.role)) {
    return { ok: false, field: "role" };
  }
  if (!config.cv || !Value.Check(CvListItemSchema, config.cv)) {
    return { ok: false, field: "cv" };
  }
  if (config.cv.parseStatus !== "READY") {
    return { ok: false, field: "cvNotReady" };
  }
  const trimmedJd = config.jobDescription.trim();
  if (trimmedJd.length > 0 && !Value.Check(CreateJobDescriptionBodySchema, { rawText: trimmedJd })) {
    return { ok: false, field: "jobDescription" };
  }
  if (config.jobDescription.length > 20_000) {
    return { ok: false, field: "jobDescription" };
  }
  if (
    !Value.Check(InterviewLevelSchema, config.level) ||
    !Value.Check(InterviewTypeSchema, config.type) ||
    !Value.Check(LanguageSchema, config.language) ||
    !Value.Check(DurationSchema, config.duration)
  ) {
    return { ok: false, field: "preferences" };
  }
  return { ok: true };
}

export type ProfileFormError = "fullName" | "targetRole" | "experienceYears";

export function validateProfileInput(
  input: UpsertProfileBody,
): { ok: true; data: UpsertProfileBody } | { ok: false; field: ProfileFormError } {
  const normalized: UpsertProfileBody = {
    fullName: input.fullName.trim(),
    targetRole: input.targetRole,
    experienceYears: input.experienceYears,
  };
  if (normalized.fullName.length === 0 || normalized.fullName.length > 100) {
    return { ok: false, field: "fullName" };
  }
  if (!Value.Check(InterviewRoleSchema, normalized.targetRole)) {
    return { ok: false, field: "targetRole" };
  }
  if (!Number.isInteger(normalized.experienceYears) || normalized.experienceYears < 0 || normalized.experienceYears > 50) {
    return { ok: false, field: "experienceYears" };
  }
  if (!Value.Check(UpsertProfileBodySchema, normalized)) {
    return { ok: false, field: "fullName" };
  }
  return { ok: true, data: normalized };
}
