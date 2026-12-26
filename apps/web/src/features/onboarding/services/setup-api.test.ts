import { beforeEach, describe, expect, it, vi } from "vitest";
import { CV_MAX_FILE_SIZE_BYTES } from "@mock-interview/contracts";
import { ApiError } from "@/shared/api/api-client";
import {
  createInterview,
  createJobDescription,
  deleteCv,
  getCv,
  getUserProfile,
  listCvs,
  uploadCv,
  upsertUserProfile,
} from "./setup-api";

const apiFetch = vi.hoisted(() => vi.fn());
vi.mock("@/shared/api/api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/shared/api/api-client")>();
  return { ...actual, apiFetch };
});

const meta = { correlationId: "req-1" };
const cvId = "11111111-1111-4111-8111-111111111111";
const jdId = "22222222-2222-4222-8222-222222222222";
const interviewId = "33333333-3333-4333-8333-333333333333";

const sampleCv = {
  id: cvId,
  originalFileName: "resume.pdf",
  fileType: "PDF" as const,
  fileSizeBytes: 120_000,
  parseStatus: "READY" as const,
  parseErrorCode: null,
  profile: null,
  createdAt: "2026-12-26T00:00:00.000Z",
};

beforeEach(() => {
  apiFetch.mockReset();
});

describe("setup-api", () => {
  it("returns null on 404 when fetching user profile", async () => {
    apiFetch.mockRejectedValueOnce(new ApiError(404, "Not found", "NOT_FOUND"));
    await expect(getUserProfile()).resolves.toBeNull();
  });

  it("upserts profile with trimmed fullName", async () => {
    const profile = {
      fullName: "Nguyen Van Hien",
      targetRole: "BACKEND" as const,
      experienceYears: 2,
      createdAt: "2026-12-26T00:00:00.000Z",
      updatedAt: "2026-12-26T00:00:00.000Z",
    };
    apiFetch.mockResolvedValueOnce(Response.json({ data: profile, error: null, meta }));
    await expect(
      upsertUserProfile({ fullName: "  Nguyen Van Hien  ", targetRole: "BACKEND", experienceYears: 2 }),
    ).resolves.toEqual(profile);
    expect(apiFetch).toHaveBeenCalledWith(
      "/api/v1/users/me/profile",
      expect.objectContaining({ method: "PUT", body: JSON.stringify({ fullName: "Nguyen Van Hien", targetRole: "BACKEND", experienceYears: 2 }) }),
    );
  });

  it("rejects non-PDF/DOCX and >5MB files before calling API", async () => {
    const txt = new File(["hello"], "resume.txt", { type: "text/plain" });
    await expect(uploadCv(txt)).rejects.toMatchObject({ status: 422, code: "CV_INVALID_TYPE" });

    const big = new File([new Uint8Array(CV_MAX_FILE_SIZE_BYTES + 1)], "big.pdf", { type: "application/pdf" });
    await expect(uploadCv(big)).rejects.toMatchObject({ status: 413 });
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it("uploads a valid CV, lists CVs, polls CV status, and deletes CV", async () => {
    const pdf = new File(["%PDF-1.4"], "resume.pdf", { type: "application/pdf" });
    apiFetch.mockResolvedValueOnce(Response.json({ data: { ...sampleCv, parseStatus: "PROCESSING" }, error: null, meta }));
    const uploaded = await uploadCv(pdf);
    expect(uploaded.parseStatus).toBe("PROCESSING");
    expect(apiFetch.mock.calls[0]?.[0]).toBe("/api/v1/cvs");

    const { profile: _ignored, ...listItem } = sampleCv;
    void _ignored;
    apiFetch.mockResolvedValueOnce(Response.json({ data: [listItem], error: null, meta }));
    await expect(listCvs()).resolves.toEqual([listItem]);

    apiFetch.mockResolvedValueOnce(Response.json({ data: sampleCv, error: null, meta }));
    await expect(getCv(cvId)).resolves.toEqual(sampleCv);

    apiFetch.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await expect(deleteCv(cvId)).resolves.toBeUndefined();
  });

  it("creates optional JD and real interview session", async () => {
    apiFetch.mockResolvedValueOnce(
      Response.json({
        data: {
          id: jdId,
          title: null,
          summary: {
            title: "Backend Engineer",
            requiredSkills: ["Node.js"],
            niceToHave: [],
            responsibilities: ["Build APIs"],
            seniorityHints: ["Junior"],
          },
          createdAt: "2026-12-26T00:00:00.000Z",
        },
        error: null,
        meta,
      }),
    );
    const jd = await createJobDescription({ rawText: "  Build Node.js APIs  " });
    expect(jd.id).toBe(jdId);

    const interview = {
      id: interviewId,
      status: "READY" as const,
      version: 1,
      cvId,
      jdId,
      role: "BACKEND" as const,
      level: "JUNIOR" as const,
      interviewType: "MIXED" as const,
      durationMinutes: 30 as const,
      language: "vi" as const,
      storeAudio: false,
      createdAt: "2026-12-26T00:00:00.000Z",
    };
    apiFetch.mockResolvedValueOnce(Response.json({ data: interview, error: null, meta }));
    await expect(
      createInterview({
        cvId,
        jdId,
        role: "BACKEND",
        level: "JUNIOR",
        interviewType: "MIXED",
        durationMinutes: 30,
        language: "vi",
      }),
    ).resolves.toEqual(interview);
  });
});
