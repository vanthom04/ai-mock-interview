import { beforeEach, describe, expect, it, vi } from "vitest";
import type { createAuthClient } from "@neon/auth/next";
import { createNeonAuthRepository } from "./neon-auth-repository";

vi.mock("@neon/auth/next", () => ({ createAuthClient: vi.fn() }));

const user = { id: "user-1", email: "candidate@example.com", name: "Candidate", emailVerified: true };
const session = { user, session: { token: "sdk-jwt" } };
const client = {
  getSession: vi.fn(),
  requestPasswordReset: vi.fn(),
  resetPassword: vi.fn(),
  signIn: { email: vi.fn(), social: vi.fn() },
  signUp: { email: vi.fn() },
  emailOtp: { verifyEmail: vi.fn(), sendVerificationOtp: vi.fn() },
  listAccounts: vi.fn(),
  linkSocial: vi.fn(),
  signOut: vi.fn(),
};
const factory = () => client as unknown as ReturnType<typeof createAuthClient>;

beforeEach(() => {
  vi.resetAllMocks();
  client.getSession.mockResolvedValue({ data: session, error: null });
  client.signIn.email.mockResolvedValue({ error: null });
  client.signUp.email.mockResolvedValue({ error: null });
  client.emailOtp.verifyEmail.mockResolvedValue({ error: null });
  client.emailOtp.sendVerificationOtp.mockResolvedValue({ error: null });
  client.listAccounts.mockResolvedValue({ data: [{ providerId: "credential" }], error: null });
  client.linkSocial.mockResolvedValue({ error: null });
  client.signOut.mockResolvedValue({ error: null });
  client.requestPasswordReset.mockResolvedValue({ error: null });
  client.resetPassword.mockResolvedValue({ error: null });
  client.signIn.social.mockResolvedValue({ error: null });
});

describe("Neon SDK repository", () => {
  it("requests a reset link through Better Auth with our fixed reset URL", async () => {
    await createNeonAuthRepository(factory).sendRecovery({ email: user.email });
    expect(client.requestPasswordReset).toHaveBeenCalledWith(
      { email: user.email, redirectTo: window.location.origin + "/reset-password" },
      { retry: 0 },
    );
  });

  it("submits the reset token and new password through the installed SDK", async () => {
    await createNeonAuthRepository(factory).resetPassword({ token: "offline-fixture", newPassword: "new-password" });
    expect(client.resetPassword).toHaveBeenCalledWith(
      { token: "offline-fixture", newPassword: "new-password" },
      { retry: 0 },
    );
  });

  it("uses Google with same-origin callbacks and rejects an external return path", async () => {
    await createNeonAuthRepository(factory).signInWithGoogle("https://outside.invalid");
    const input = client.signIn.social.mock.calls[0][0];
    expect(input.provider).toBe("google");
    const callback = new URL(input.callbackURL);
    expect(callback.origin).toBe(window.location.origin);
    expect(callback.pathname).toBe("/auth/callback");
    expect(callback.searchParams.get("from")).toBe("/app");
    expect(input.errorCallbackURL).toBe(window.location.origin + "/login?oauthError=1");
  });

  it.each(["requestPasswordReset", "resetPassword", "google"])(
    "propagates provider errors without reporting success: %s",
    async (method) => {
      const error = { code: "REJECTED", message: "Provider rejected" };
      client.requestPasswordReset.mockResolvedValue({ error });
      client.resetPassword.mockResolvedValue({ error });
      client.signIn.social.mockResolvedValue({ error });
      const repo = createNeonAuthRepository(factory);
      await expect(
        method === "google"
          ? repo.signInWithGoogle("/app")
          : method === "resetPassword"
            ? repo.resetPassword({ token: "offline-fixture", newPassword: "password123" })
            : repo.sendRecovery({ email: user.email }),
      ).rejects.toMatchObject({ code: "REJECTED" });
    },
  );

  it("restores the current user and gets the JWT from the SDK session", async () => {
    const repository = createNeonAuthRepository(factory);
    await expect(repository.restore()).resolves.toEqual({
      id: user.id,
      email: user.email,
      displayName: user.name,
      emailVerified: true,
    });
    await expect(repository.getToken({ forceRefresh: false })).resolves.toBe("sdk-jwt");
  });

  it("verifies email OTP and checks the actual SDK session", async () => {
    const repository = createNeonAuthRepository(factory);
    await expect(repository.verifyEmailOtp({ email: user.email, otp: "123456" })).resolves.toEqual({
      id: user.id,
      email: user.email,
      displayName: user.name,
      emailVerified: true,
    });
    expect(client.emailOtp.verifyEmail).toHaveBeenCalledWith({ email: user.email, otp: "123456" }, { retry: 0 });
  });

  it("returns null after OTP verification when the server does not auto-create a session", async () => {
    client.getSession.mockResolvedValueOnce({ data: null, error: null });
    await expect(
      createNeonAuthRepository(factory).verifyEmailOtp({ email: user.email, otp: "123456" }),
    ).resolves.toBeNull();
  });

  it("resends email verification OTP with email-verification type", async () => {
    await createNeonAuthRepository(factory).resendVerificationOtp({ email: user.email });
    expect(client.emailOtp.sendVerificationOtp).toHaveBeenCalledWith(
      { email: user.email, type: "email-verification" },
      { retry: 0 },
    );
  });

  it("lists linked providers from the backend SDK", async () => {
    client.listAccounts.mockResolvedValueOnce({
      data: [{ providerId: "credential" }, { providerId: "google" }],
      error: null,
    });
    await expect(createNeonAuthRepository(factory).listLinkedProviders()).resolves.toEqual(["credential", "google"]);
  });

  it("links Google with same-origin callbacks", async () => {
    await createNeonAuthRepository(factory).linkGoogle("https://outside.invalid");
    const input = client.linkSocial.mock.calls[0][0];
    expect(input.provider).toBe("google");
    expect(input.callbackURL).toBe(window.location.origin + "/app");
    expect(input.errorCallbackURL).toBe(window.location.origin + "/app/profile?linkError=1");
  });

  it("signs in with the actual password and reads the canonical SDK session", async () => {
    await createNeonAuthRepository(factory).signIn({ email: user.email, password: "correct-password" });
    expect(client.signIn.email).toHaveBeenCalledWith({ email: user.email, password: "correct-password" }, { retry: 0 });
    expect(client.getSession).toHaveBeenCalledWith(
      expect.objectContaining({
        query: { disableCookieCache: true },
        fetchOptions: { retry: 0, headers: { "X-Force-Fetch": "true" } },
      }),
    );
  });

  it("registers using name/email/password without fabricating an identity", async () => {
    const result = await createNeonAuthRepository(factory).register({
      displayName: "Candidate",
      email: user.email,
      password: "new-password",
    });
    expect(client.signUp.email).toHaveBeenCalledWith(
      { name: "Candidate", email: user.email, password: "new-password" },
      { retry: 0 },
    );
    expect(result?.id).toBe(user.id);
  });

  it("returns no authenticated user when registration requires email verification", async () => {
    client.getSession.mockResolvedValue({ data: null, error: null });
    await expect(
      createNeonAuthRepository(factory).register({
        displayName: "Candidate",
        email: user.email,
        password: "new-password",
      }),
    ).resolves.toBeNull();
  });

  it.each(["restore", "getToken"])("treats an expired session as signed out for %s", async (method) => {
    client.getSession.mockResolvedValue({ data: null, error: { status: 401 } });
    const repository = createNeonAuthRepository(factory);
    await expect(
      method === "restore" ? repository.restore() : repository.getToken({ forceRefresh: true }),
    ).resolves.toBeNull();
  });

  it.each(["signIn", "register", "signOut"])("propagates SDK errors for %s", async (method) => {
    const error = { message: "Service rejected request", code: "REJECTED" };
    client.signIn.email.mockResolvedValue({ error });
    client.signUp.email.mockResolvedValue({ error });
    client.signOut.mockResolvedValue({ error });
    const repository = createNeonAuthRepository(factory);
    const result =
      method === "signIn"
        ? repository.signIn({ email: user.email, password: "wrong-password" })
        : method === "register"
          ? repository.register({ email: user.email, password: "new-password", displayName: "Candidate" })
          : repository.signOut();
    await expect(result).rejects.toMatchObject({ code: "REJECTED", message: error.message });
  });

  it("does not hide session service outages as a signed-out session", async () => {
    client.getSession.mockResolvedValue({ data: null, error: { status: 503, message: "Unavailable" } });
    await expect(createNeonAuthRepository(factory).restore()).rejects.toThrow("Unavailable");
  });

  it("calls SDK signOut instead of deleting a browser-only identity", async () => {
    await createNeonAuthRepository(factory).signOut();
    expect(client.signOut).toHaveBeenCalledWith({}, { retry: 0 });
  });
});
