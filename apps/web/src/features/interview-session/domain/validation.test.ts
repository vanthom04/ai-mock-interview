import { describe, expect, it } from "vitest";
import { defaultInterviewConfig, type CvDocument } from "./models";
import { validateInterviewConfig, validateProfileInput } from "./validation";

const readyCv: CvDocument = {
  id: "11111111-1111-4111-8111-111111111111",
  originalFileName: "cv.pdf",
  fileType: "PDF",
  fileSizeBytes: 120_000,
  parseStatus: "READY",
  parseErrorCode: null,
  createdAt: "2026-12-26T00:00:00.000Z",
};

describe("interview configuration validation (TypeBox)", () => {
  it("requires a READY CV and valid contract enums", () => {
    expect(validateInterviewConfig(defaultInterviewConfig)).toEqual({ ok: false, field: "cv" });
    expect(
      validateInterviewConfig({
        ...defaultInterviewConfig,
        cv: { ...readyCv, parseStatus: "PROCESSING" },
      }),
    ).toEqual({ ok: false, field: "cvNotReady" });
    expect(
      validateInterviewConfig({
        ...defaultInterviewConfig,
        role: "PRODUCT_DESIGNER" as never,
        cv: readyCv,
      }),
    ).toEqual({ ok: false, field: "role" });
  });

  it("accepts a complete setup with optional JD within 20,000 characters", () => {
    const input = {
      ...defaultInterviewConfig,
      role: "FRONTEND" as const,
      level: "MIDDLE" as const,
      type: "TECHNICAL" as const,
      cv: readyCv,
    };
    expect(validateInterviewConfig(input)).toEqual({ ok: true });
    expect(validateInterviewConfig({ ...input, jobDescription: "React & TypeScript" })).toEqual({ ok: true });
    expect(validateInterviewConfig({ ...input, jobDescription: "x".repeat(20_001) })).toEqual({
      ok: false,
      field: "jobDescription",
    });
  });

  it("validates candidate profile inputs against UpsertProfileBodySchema", () => {
    expect(
      validateProfileInput({ fullName: "  Nguyen Van Hien  ", targetRole: "FULLSTACK", experienceYears: 2 }),
    ).toEqual({
      ok: true,
      data: { fullName: "Nguyen Van Hien", targetRole: "FULLSTACK", experienceYears: 2 },
    });
    expect(validateProfileInput({ fullName: "   ", targetRole: "BACKEND", experienceYears: 1 })).toEqual({
      ok: false,
      field: "fullName",
    });
    expect(validateProfileInput({ fullName: "Candidate", targetRole: "BACKEND", experienceYears: 51 })).toEqual({
      ok: false,
      field: "experienceYears",
    });
  });
});
