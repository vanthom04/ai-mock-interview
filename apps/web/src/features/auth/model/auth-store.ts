import { create } from "zustand";
import { AuthError, type AuthRepository, type AuthUser } from "../domain/auth-repository";
import type { ForgotPasswordInput, RegisterInput, SignInInput } from "../domain/validation";
import { createNeonAuthRepository } from "../services/neon-auth-repository";
import { configureApiAuth } from "@/shared/api/api-client";
import { useAppStore } from "@/features/app-shell/model/app-store";
import { useInterviewStore } from "@/features/interview-session/model/interview-store";

type AuthState = {
  user: AuthUser | null;
  hydrated: boolean;
  pending: boolean;
  error: string | null;
  restoreError: string | null;
  sessionRevision: number;
  hydrate: () => Promise<void>;
  signIn: (input: SignInInput) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  verifyEmailOtp: (input: { email: string; otp: string }) => Promise<AuthUser | null>;
  resendVerificationOtp: (input: { email: string }) => Promise<void>;
  recover: (input: ForgotPasswordInput) => Promise<void>;
  resetPassword: (input: { token: string; newPassword: string }) => Promise<void>;
  signInWithGoogle: (returnTo: string) => Promise<void>;
  listLinkedProviders: () => Promise<string[]>;
  linkGoogle: (returnTo: string) => Promise<void>;
  signOut: () => Promise<void>;
  clearError: () => void;
  expire: () => void;
};

type Dependencies = {
  repository: AuthRepository;
  hydrateApp: () => void;
  clearPersonalData: () => void;
  clearInterview: () => void;
};

export function createAuthStore({ repository, hydrateApp, clearPersonalData, clearInterview }: Dependencies) {
  let hydration: Promise<void> | null = null;
  let hydrationRevision = -1;
  let revision = 0;
  const clear = () => {
    clearPersonalData();
    clearInterview();
  };
  const store = create<AuthState>((set, get) => ({
    user: null,
    hydrated: false,
    pending: false,
    error: null,
    restoreError: null,
    sessionRevision: 0,
    hydrate: async () => {
      if (get().hydrated && !get().restoreError) return;
      if (hydration && hydrationRevision === revision) return hydration;
      const current = revision;
      hydrationRevision = current;
      set({ hydrated: false, restoreError: null });
      hydration = Promise.resolve().then(async () => {
        try {
          const user = await repository.restore();
          if (revision !== current) return;
          if (user) hydrateApp();
          else clear();
          set({ user, hydrated: true, restoreError: null });
        } catch (error) {
          if (revision === current)
            set({
              user: null,
              hydrated: true,
              restoreError: error instanceof Error ? error.message : "Unable to restore session.",
            });
        } finally {
          if (hydrationRevision === current) hydration = null;
        }
      });
      return hydration;
    },
    signIn: async (input) => {
      const current = ++revision;
      set({ pending: true, error: null, sessionRevision: current });
      try {
        const user = await repository.signIn(input);
        if (revision !== current) return;
        clear();
        set({ user, hydrated: true, pending: false, restoreError: null });
      } catch (error) {
        if (revision === current)
          set({ pending: false, hydrated: true, error: error instanceof Error ? error.message : "Sign-in failed." });
        throw error;
      }
    },
    register: async (input) => {
      const current = ++revision;
      set({ pending: true, error: null, sessionRevision: current });
      try {
        const user = await repository.register(input);
        if (revision !== current) return;
        clear();
        set({ user, hydrated: true, pending: false, restoreError: null });
      } catch (error) {
        if (revision === current)
          set({
            pending: false,
            hydrated: true,
            error: error instanceof Error ? error.message : "Registration failed.",
          });
        throw error;
      }
    },
    verifyEmailOtp: async (input) => {
      const current = ++revision;
      set({ pending: true, error: null, sessionRevision: current });
      try {
        const user = await repository.verifyEmailOtp(input);
        if (revision !== current) return null;
        if (user) clear();
        set({ user, hydrated: true, pending: false, restoreError: null });
        return user;
      } catch (error) {
        if (revision === current)
          set({
            pending: false,
            hydrated: true,
            error: error instanceof Error ? error.message : "Verification failed.",
          });
        throw error;
      }
    },
    resendVerificationOtp: async (input) => {
      const current = revision;
      set({ pending: true, error: null });
      try {
        await repository.resendVerificationOtp(input);
        if (revision === current) set({ pending: false });
      } catch (error) {
        if (revision === current)
          set({
            pending: false,
            error: error instanceof Error ? error.message : "Unable to resend verification code.",
          });
        throw error;
      }
    },
    listLinkedProviders: async () => {
      try {
        return await repository.listLinkedProviders();
      } catch (error) {
        if (error instanceof AuthError && (error.status === 401 || error.code === "SESSION_EXPIRED")) {
          get().expire();
        }
        throw error;
      }
    },
    linkGoogle: async (returnTo) => {
      const user = get().user;
      if (!user) {
        get().expire();
        throw new AuthError("Please sign in again.", "SESSION_EXPIRED", 401);
      }
      if (!user.emailVerified) {
        throw new AuthError("Verify your email before linking Google.", "EMAIL_NOT_VERIFIED");
      }
      const current = revision;
      set({ pending: true, error: null });
      try {
        await repository.linkGoogle(returnTo);
        if (revision === current) set({ pending: false });
      } catch (error) {
        if (error instanceof AuthError && (error.status === 401 || error.code === "SESSION_EXPIRED")) {
          get().expire();
        } else if (revision === current) {
          set({ pending: false, error: error instanceof Error ? error.message : "Unable to link Google account." });
        }
        throw error;
      }
    },
    signInWithGoogle: async (returnTo) => {
      const current = ++revision;
      set({ pending: true, error: null, sessionRevision: current });
      try {
        // Clear local data before the SDK navigates away to another identity.
        clear();
        await repository.signInWithGoogle(returnTo);
        if (revision === current) set({ pending: false });
      } catch (error) {
        if (revision === current) {
          const message = error instanceof Error ? error.message : "Google sign-in failed.";
          set({
            pending: false,
            hydrated: true,
            error: message,
            restoreError: get().hydrated ? get().restoreError : message,
          });
        }
        throw error;
      }
    },
    resetPassword: async (input) => {
      const current = ++revision;
      set({ pending: true, error: null, sessionRevision: current });
      try {
        await repository.resetPassword(input);
        if (revision !== current) return;
        clear();
        set({ user: null, hydrated: true, restoreError: null, pending: false });
      } catch (error) {
        if (revision === current)
          set({
            pending: false,
            hydrated: true,
            restoreError: get().hydrated ? get().restoreError : "Unable to restore session. Please retry.",
          });
        throw error;
      }
    },
    recover: async (input) => {
      const current = revision;
      set({ pending: true, error: null });
      try {
        await repository.sendRecovery(input);
        if (revision === current) set({ pending: false });
      } catch (error) {
        if (revision === current)
          set({ pending: false, error: error instanceof Error ? error.message : "Recovery failed." });
        throw error;
      }
    },
    signOut: async () => {
      const current = ++revision;
      set({ pending: true, error: null, sessionRevision: current });
      try {
        await repository.signOut();
        if (revision !== current) return;
        clear();
        set({ user: null, hydrated: true, pending: false, error: null, restoreError: null });
      } catch (error) {
        if (revision === current) {
          const message = error instanceof Error ? error.message : "Sign-out failed.";
          // The old restore was invalidated. Settle loading and offer a fresh restore
          // when no account was established before logout failed.
          set({
            pending: false,
            hydrated: true,
            error: message,
            restoreError: get().hydrated ? get().restoreError : message,
          });
        }
        throw error;
      }
    },
    clearError: () => set({ error: null }),
    expire: () => {
      revision++;
      set({ sessionRevision: revision });
      clear();
      set({ user: null, hydrated: true, pending: false, restoreError: null, error: "Please sign in again." });
    },
  }));
  return store;
}

const repository = createNeonAuthRepository();
export const useAuthStore = createAuthStore({
  repository,
  hydrateApp: () => useAppStore.getState().hydrate(),
  clearPersonalData: () => useAppStore.getState().clearPersonalData(),
  clearInterview: () => useInterviewStore.getState().clear(),
});
configureApiAuth(
  {
    getSessionVersion: () => useAuthStore.getState().sessionRevision,
    getToken: (options) => {
      if (useAuthStore.getState().pending) {
        throw new DOMException("Authentication is changing", "AbortError");
      }
      return repository.getToken(options);
    },
  },
  () => useAuthStore.getState().expire(),
);
