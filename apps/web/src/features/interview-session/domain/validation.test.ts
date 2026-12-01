import { describe, expect, it } from "vitest";
import { defaultInterviewConfig } from "./models";
import { interviewConfigSchema } from "./validation";

describe("interview setup validation", () => {
  it("requires both a target role and a ready CV", () => {
    expect(interviewConfigSchema.safeParse(defaultInterviewConfig).success).toBe(false);
    expect(interviewConfigSchema.safeParse({ ...defaultInterviewConfig, role: "Product Designer" }).success).toBe(false);
  });

  it("accepts a valid setup and bounds the job description", () => {
    const input = {
      ...defaultInterviewConfig,
      role: "Product Designer",
      cv: { id: "cv-1", name: "profile.pdf", mimeType: "application/pdf", sizeBytes: 4096, status: "ready" as const },
    };
    expect(interviewConfigSchema.safeParse(input).success).toBe(true);
    expect(interviewConfigSchema.safeParse({ ...input, jobDescription: "x".repeat(20_001) }).success).toBe(false);
  });
});
