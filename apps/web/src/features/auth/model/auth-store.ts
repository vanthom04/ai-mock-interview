import { create } from "zustand";
import type { AuthUser } from "../domain/auth-repository";
import type { ForgotPasswordInput, RegisterInput, SignInInput } from "../domain/validation";
import { MockAuthRepository } from "../services/mock-auth-repository";
import { useAppStore } from "@/features/app-shell/model/app-store";
import { useInterviewStore } from "@/features/interview-session/model/interview-store";

const repository = new MockAuthRepository();
let hydration: Promise<void> | null = null;

type AuthState = {
  user: AuthUser | null;
  hydrated: boolean;
  pending: boolean;
  error: string | null;
  hydrate: () => Promise<void>;
  signIn: (input: SignInInput) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  recover: (input: ForgotPasswordInput) => Promise<void>;
  signOut: () => Promise<void>;
  clearError: () => void;
};

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  hydrated: false,
  pending: false,
  error: null,
  hydrate: async () => {
    if (useAuthStore.getState().hydrated) return;
    hydration ??= (async () => {
      const user = await repository.restore();
      await useAppStore.getState().hydrate();
      set({ user, hydrated: true });
    })();
    await hydration;
  },
  signIn: async (input) => {
    set({ pending: true, error: null });
    try {
      const user = await repository.signIn(input);
      set({ user, pending: false });
    } catch (error) {
      set({ pending: false, error: error instanceof Error ? error.message : "Sign-in failed." });
      throw error;
    }
  },
  register: async (input) => {
    set({ pending: true, error: null });
    try {
      const user = await repository.register(input);
      useAppStore.getState().clearSessions();
      set({ user, pending: false });
    } catch (error) {
      set({ pending: false, error: error instanceof Error ? error.message : "Registration failed." });
      throw error;
    }
  },
  recover: async (input) => {
    set({ pending: true, error: null });
    try {
      await repository.sendRecovery(input);
      set({ pending: false });
    } catch (error) {
      set({ pending: false, error: error instanceof Error ? error.message : "Recovery failed." });
      throw error;
    }
  },
  signOut: async () => {
    set({ pending: true });
    await repository.signOut();
    useAppStore.getState().clearPersonalData();
    useInterviewStore.getState().clear();
    set({ user: null, pending: false, error: null });
  },
  clearError: () => set({ error: null }),
}));
