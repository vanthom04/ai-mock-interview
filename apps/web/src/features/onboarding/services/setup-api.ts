import {
  CV_MAX_FILE_SIZE_BYTES,
  CreateInterviewBodySchema,
  CreateJobDescriptionBodySchema,
  CvListResponseSchema,
  CvParamsSchema,
  CvResponseSchema,
  InterviewResponseSchema,
  JobDescriptionResponseSchema,
  UpsertProfileBodySchema,
  UserProfileResponseSchema,
  type CreateInterviewBody,
  type CreateJobDescriptionBody,
  type Cv,
  type CvListItem,
  type Interview,
  type JobDescription,
  type UpsertProfileBody,
  type UserProfile,
} from "@mock-interview/contracts";
import type { Static, TSchema } from "typebox";
import { Value } from "typebox/value";
import { ApiError, apiFetch } from "@/shared/api/api-client";

async function parseEnvelope<T extends TSchema>(
  response: Response,
  schema: T,
  signal?: AbortSignal,
): Promise<Static<T>> {
  const payload: unknown = await response.json();
  signal?.throwIfAborted();
  if (!Value.Check(schema, payload)) {
    throw new Error("Phản hồi từ máy chủ không đúng định dạng.");
  }
  return payload;
}

export async function getUserProfile(signal?: AbortSignal): Promise<UserProfile | null> {
  try {
    const response = await apiFetch("/api/v1/users/me/profile", { signal });
    return (await parseEnvelope(response, UserProfileResponseSchema, signal)).data;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export async function upsertUserProfile(body: UpsertProfileBody, signal?: AbortSignal): Promise<UserProfile> {
  const normalized: UpsertProfileBody = {
    ...body,
    fullName: body.fullName.trim(),
  };
  if (!Value.Check(UpsertProfileBodySchema, normalized)) {
    throw new ApiError(422, "Thông tin hồ sơ không hợp lệ.", "VALIDATION_ERROR");
  }
  const response = await apiFetch("/api/v1/users/me/profile", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(normalized),
    signal,
  });
  return (await parseEnvelope(response, UserProfileResponseSchema, signal)).data;
}

export async function listCvs(signal?: AbortSignal): Promise<CvListItem[]> {
  const response = await apiFetch("/api/v1/cvs?limit=20", { signal });
  return (await parseEnvelope(response, CvListResponseSchema, signal)).data;
}

export function validateCvFile(file: File): "invalid_type" | "too_large" | null {
  const extension = file.name.split(".").pop()?.toLowerCase();
  if (!extension || !["pdf", "docx"].includes(extension)) return "invalid_type";
  if (file.size <= 0 || file.size > CV_MAX_FILE_SIZE_BYTES) return "too_large";
  return null;
}

export async function uploadCv(file: File, signal?: AbortSignal): Promise<Cv> {
  const validation = validateCvFile(file);
  if (validation === "invalid_type") {
    throw new ApiError(422, "Chỉ hỗ trợ tệp PDF hoặc DOCX.", "CV_INVALID_TYPE");
  }
  if (validation === "too_large") {
    throw new ApiError(413, "Tệp CV vượt quá giới hạn 5 MB.", "BAD_REQUEST");
  }
  const formData = new FormData();
  formData.append("file", file);
  const response = await apiFetch("/api/v1/cvs", {
    method: "POST",
    body: formData,
    signal,
  });
  return (await parseEnvelope(response, CvResponseSchema, signal)).data;
}

export async function getCv(cvId: string, signal?: AbortSignal): Promise<Cv> {
  if (!Value.Check(CvParamsSchema, { cvId })) {
    throw new ApiError(422, "ID CV không hợp lệ.", "VALIDATION_ERROR");
  }
  const response = await apiFetch(`/api/v1/cvs/${cvId}`, { signal });
  return (await parseEnvelope(response, CvResponseSchema, signal)).data;
}

export async function deleteCv(cvId: string, signal?: AbortSignal): Promise<void> {
  if (!Value.Check(CvParamsSchema, { cvId })) {
    throw new ApiError(422, "ID CV không hợp lệ.", "VALIDATION_ERROR");
  }
  await apiFetch(`/api/v1/cvs/${cvId}`, { method: "DELETE", signal });
}

export async function createJobDescription(
  body: CreateJobDescriptionBody,
  signal?: AbortSignal,
): Promise<JobDescription> {
  const normalized: CreateJobDescriptionBody = {
    ...(body.title?.trim() ? { title: body.title.trim() } : {}),
    rawText: body.rawText.trim(),
  };
  if (!Value.Check(CreateJobDescriptionBodySchema, normalized)) {
    throw new ApiError(422, "Mô tả công việc không hợp lệ.", "VALIDATION_ERROR");
  }
  const response = await apiFetch("/api/v1/job-descriptions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(normalized),
    signal,
  });
  return (await parseEnvelope(response, JobDescriptionResponseSchema, signal)).data;
}

export async function createInterview(body: CreateInterviewBody, signal?: AbortSignal): Promise<Interview> {
  if (!Value.Check(CreateInterviewBodySchema, body)) {
    throw new ApiError(422, "Cấu hình phiên phỏng vấn không hợp lệ.", "VALIDATION_ERROR");
  }
  const response = await apiFetch("/api/v1/interviews", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  return (await parseEnvelope(response, InterviewResponseSchema, signal)).data;
}
