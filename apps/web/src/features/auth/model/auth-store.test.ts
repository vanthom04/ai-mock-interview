import { describe, expect, it, vi } from "vitest";
import { AuthError, type AuthRepository } from "../domain/auth-repository";
import { createAuthStore, useAuthStore } from "./auth-store";
import { apiFetch } from "@/shared/api/api-client";

vi.mock("@neon/auth/next", () => ({ createAuthClient: vi.fn() }));
const user = { id: "user-1", email: "candidate@example.com", displayName: "Candidate", emailVerified: true };
function setup() {
  const repository = {
    restore: vi.fn().mockResolvedValue(user),
    signIn: vi.fn().mockResolvedValue(user),
    register: vi.fn().mockResolvedValue(user),
    verifyEmailOtp: vi.fn().mockResolvedValue(user),
    resendVerificationOtp: vi.fn().mockResolvedValue(undefined),
    signOut: vi.fn().mockResolvedValue(undefined),
    getToken: vi.fn().mockResolvedValue("jwt"),
    sendRecovery: vi.fn(),
    resetPassword: vi.fn().mockResolvedValue(undefined),
    signInWithGoogle: vi.fn().mockResolvedValue(undefined),
    listLinkedProviders: vi.fn().mockResolvedValue(["credential"]),
    linkGoogle: vi.fn().mockResolvedValue(undefined),
  } satisfies AuthRepository;
  const dependencies = { repository, hydrateApp: vi.fn(), clearPersonalData: vi.fn(), clearInterview: vi.fn() };
  return { ...dependencies, store: createAuthStore(dependencies) };
}

describe("real auth session state", () => {
  it("verifies OTP and only sets user when the backend creates a session", async () => {
    const { store, repository, clearPersonalData } = setup();
    repository.verifyEmailOtp.mockResolvedValueOnce(null);
    await expect(store.getState().verifyEmailOtp({ email: user.email, otp: "123456" })).resolves.toBeNull();
    expect(store.getState().user).toBeNull();
    expect(clearPersonalData).not.toHaveBeenCalled();

    repository.verifyEmailOtp.mockResolvedValueOnce(user);
    await expect(store.getState().verifyEmailOtp({ email: user.email, otp: "654321" })).resolves.toEqual(user);
    expect(store.getState().user).toEqual(user);
    expect(clearPersonalData).toHaveBeenCalledOnce();
  });

  it("blocks Google linking when email is unverified and expires session on 401", async () => {
    const { store, repository, clearPersonalData } = setup();
    store.setState({ user: { ...user, emailVerified: false }, hydrated: true });
    await expect(store.getState().linkGoogle("/app/profile")).rejects.toMatchObject({ code: "EMAIL_NOT_VERIFIED" });
    expect(repository.linkGoogle).not.toHaveBeenCalled();

    store.setState({ user, hydrated: true });
    repository.linkGoogle.mockRejectedValueOnce(new AuthError("Expired", "SESSION_EXPIRED", 401));
    await expect(store.getState().linkGoogle("/app/profile")).rejects.toMatchObject({ code: "SESSION_EXPIRED" });
    expect(store.getState().user).toBeNull();
    expect(clearPersonalData).toHaveBeenCalledOnce();
  });

  it("invalidates pending API work before Google navigation and clears previous personal data", async () => {
    const { store, repository, clearPersonalData } = setup();
    await store.getState().signInWithGoogle("/app/history");
    expect(repository.signInWithGoogle).toHaveBeenCalledWith("/app/history");
    expect(clearPersonalData).toHaveBeenCalledOnce();
    expect(store.getState()).toMatchObject({ pending: false, sessionRevision: 1 });
  });

  it.each(["resetPassword", "signInWithGoogle"] as const)(
    "settles pending and surfaces errors for %s",
    async (method) => {
      const { store, repository } = setup();
      repository[method].mockRejectedValueOnce(new Error("Provider unavailable"));
      await expect(
        method === "resetPassword"
          ? store.getState().resetPassword({ token: "offline-fixture", newPassword: "password123" })
          : store.getState().signInWithGoogle("/app"),
      ).rejects.toThrow("Provider unavailable");
      expect(store.getState().pending).toBe(false);
    },
  );

  it("clears old local session data after a successful password reset", async () => {
    const { store, clearPersonalData } = setup();
    store.setState({ user, hydrated: true });
    await store.getState().resetPassword({ token: "offline-fixture", newPassword: "password123" });
    expect(store.getState()).toMatchObject({ user: null, pending: false, hydrated: true });
    expect(clearPersonalData).toHaveBeenCalledOnce();
  });

  it("can retry restoration without waiting for the invalidated restore to finish", async () => {
    const { store, repository } = setup();
    const oldRestore = Promise.withResolvers<typeof user>();
    repository.restore.mockReturnValueOnce(oldRestore.promise);
    const oldHydration = store.getState().hydrate();
    repository.signOut.mockRejectedValueOnce(new Error("Offline"));
    await expect(store.getState().signOut()).rejects.toThrow("Offline");
    await store.getState().hydrate();
    expect(repository.restore).toHaveBeenCalledTimes(2);
    expect(store.getState()).toMatchObject({ user, hydrated: true, restoreError: null });
    oldRestore.resolve({ ...user, id: "stale-user" });
    await oldHydration;
    expect(store.getState().user).toEqual(user);
  });

  it.each([true, false])(
    "settles hydration and allows restore retry after failed logout (restore finishes first=%s)",
    async (restoreFirst) => {
      const { store, repository } = setup();
      const restored = Promise.withResolvers<typeof user>();
      const logout = Promise.withResolvers<void>();
      repository.restore.mockReturnValueOnce(restored.promise);
      repository.signOut.mockReturnValueOnce(logout.promise);
      const hydration = store.getState().hydrate();
      const signOut = store.getState().signOut();
      const rejected = expect(signOut).rejects.toThrow("Offline");
      if (restoreFirst) {
        restored.resolve(user);
        await hydration;
      }
      logout.reject(new Error("Offline"));
      await rejected;
      if (!restoreFirst) {
        restored.resolve(user);
        await hydration;
      }
      expect(store.getState()).toMatchObject({ hydrated: true, pending: false, user: null, restoreError: "Offline" });
      await store.getState().hydrate();
      expect(store.getState()).toMatchObject({ hydrated: true, user, restoreError: null });
    },
  );

  it("invalidates old request scopes even when signing back into the same account", async () => {
    const { store } = setup();
    await store.getState().signIn({ email: user.email, password: "password123" });
    const first = store.getState().sessionRevision;
    await store.getState().signOut();
    expect(store.getState().sessionRevision).toBeGreaterThan(first);
    const signedOut = store.getState().sessionRevision;
    await store.getState().signIn({ email: user.email, password: "password123" });
    expect(store.getState().sessionRevision).toBeGreaterThan(signedOut);
  });

  it("blocks the production API binding during an authentication transition", async () => {
    const original = useAuthStore.getState();
    vi.stubGlobal("fetch", vi.fn());
    try {
      useAuthStore.setState({ pending: true });
      await expect(apiFetch("/api/v1/users/me")).rejects.toMatchObject({ name: "AbortError" });
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      useAuthStore.setState(original);
      vi.unstubAllGlobals();
    }
  });

  it("registers and clears data belonging to a previous account", async () => {
    const { store, clearPersonalData, clearInterview } = setup();
    await store.getState().register({ email: user.email, password: "new-password", displayName: user.displayName });
    expect(store.getState()).toMatchObject({ user, hydrated: true, pending: false, error: null });
    expect(clearPersonalData).toHaveBeenCalledOnce();
    expect(clearInterview).toHaveBeenCalledOnce();
  });

  it("does not authenticate a registration without a session", async () => {
    const { store, repository } = setup();
    repository.register.mockResolvedValue(null);
    await store.getState().register({ email: user.email, password: "new-password", displayName: user.displayName });
    expect(store.getState()).toMatchObject({ user: null, hydrated: true, pending: false });
  });

  it.each(["register", "signIn"] as const)("clears pending and exposes an error when %s fails", async (method) => {
    const { store, repository } = setup();
    repository[method].mockRejectedValue(new Error("Rejected"));
    const input = { email: user.email, password: "wrong-password", displayName: user.displayName };
    await expect(store.getState()[method](input)).rejects.toThrow("Rejected");
    expect(store.getState()).toMatchObject({ user: null, pending: false, error: "Rejected" });
  });

  it("restores sign-in after a page reload using the SDK, with one hydration request", async () => {
    const { store, repository, hydrateApp } = setup();
    await Promise.all([store.getState().hydrate(), store.getState().hydrate()]);
    expect(repository.restore).toHaveBeenCalledOnce();
    expect(hydrateApp).toHaveBeenCalledOnce();
    expect(store.getState()).toMatchObject({ user, hydrated: true, restoreError: null });
    await store.getState().hydrate();
    expect(repository.restore).toHaveBeenCalledOnce();
  });

  it("shows a retryable restore error and recovers after a temporary outage", async () => {
    const { store, repository } = setup();
    repository.restore.mockRejectedValueOnce(new Error("Offline"));
    await store.getState().hydrate();
    expect(store.getState()).toMatchObject({ user: null, hydrated: true, restoreError: "Offline" });
    await store.getState().hydrate();
    expect(store.getState()).toMatchObject({ user, hydrated: true, restoreError: null });
  });

  it("restores an expired or absent session as signed out and clears personal data", async () => {
    const { store, repository, clearPersonalData } = setup();
    repository.restore.mockResolvedValue(null);
    await store.getState().hydrate();
    expect(store.getState()).toMatchObject({ user: null, hydrated: true, restoreError: null });
    expect(clearPersonalData).toHaveBeenCalledOnce();
  });

  it("ends the remote session before clearing local data", async () => {
    const { store, repository, clearPersonalData, clearInterview } = setup();
    store.setState({ user, hydrated: true });
    await store.getState().signOut();
    expect(repository.signOut).toHaveBeenCalledOnce();
    expect(store.getState()).toMatchObject({ user: null, hydrated: true, pending: false, error: null });
    expect(clearPersonalData).toHaveBeenCalledOnce();
    expect(clearInterview).toHaveBeenCalledOnce();
  });

  it("keeps the account visible and allows a retry if remote sign-out fails", async () => {
    const { store, repository, clearPersonalData } = setup();
    store.setState({ user, hydrated: true });
    repository.signOut.mockRejectedValueOnce(new Error("Offline"));
    await expect(store.getState().signOut()).rejects.toThrow("Offline");
    expect(store.getState()).toMatchObject({ user, pending: false, error: "Offline" });
    expect(clearPersonalData).not.toHaveBeenCalled();
    await store.getState().signOut();
    expect(store.getState().user).toBeNull();
  });

  it("prevents a slow hydration from resurrecting a signed-out session", async () => {
    const { store, repository } = setup();
    let resolve!: (value: typeof user) => void;
    repository.restore.mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    const hydration = store.getState().hydrate();
    await store.getState().signOut();
    resolve(user);
    await hydration;
    expect(store.getState()).toMatchObject({ user: null, hydrated: true, pending: false });
  });

  it("settles loading when failed sign-in supersedes an in-flight restore", async () => {
    const { store, repository } = setup();
    let resolve!: (value: typeof user) => void;
    repository.restore.mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    const hydration = store.getState().hydrate();
    repository.signIn.mockRejectedValueOnce(new Error("Invalid credentials"));
    await expect(store.getState().signIn({ email: user.email, password: "wrong-password" })).rejects.toThrow();
    resolve(user);
    await hydration;
    expect(store.getState()).toMatchObject({ user: null, hydrated: true, pending: false });
  });

  it("invalidates the local state after bounded API authentication failure", () => {
    const { store, clearPersonalData } = setup();
    store.setState({ user, hydrated: true });
    store.getState().expire();
    expect(store.getState()).toMatchObject({ user: null, pending: false, hydrated: true });
    expect(clearPersonalData).toHaveBeenCalledOnce();
  });
});
