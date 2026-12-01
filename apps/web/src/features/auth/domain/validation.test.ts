import { describe, expect, it } from "vitest";
import { forgotPasswordSchema, registerSchema, signInSchema } from "./validation";

describe("mock authentication forms", () => {
  it("requires a valid email and an eight-character password", () => {
    expect(signInSchema.safeParse({ email: "candidate@example.com", password: "practice123" }).success).toBe(true);
    expect(signInSchema.safeParse({ email: "invalid", password: "short" }).success).toBe(false);
  });

  it("requires a display name for registration", () => {
    expect(registerSchema.safeParse({ email: "candidate@example.com", password: "practice123", displayName: "Mai Nguyen" }).success).toBe(true);
    expect(registerSchema.safeParse({ email: "candidate@example.com", password: "practice123", displayName: " " }).success).toBe(false);
  });

  it("accepts only an email for password recovery", () => {
    expect(forgotPasswordSchema.safeParse({ email: "candidate@example.com" }).success).toBe(true);
    expect(forgotPasswordSchema.safeParse({ email: "bad-address" }).success).toBe(false);
  });
});
