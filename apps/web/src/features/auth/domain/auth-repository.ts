import type { ForgotPasswordInput, RegisterInput, SignInInput } from "./validation";
import type { TokenProvider } from "@/shared/api/api-client";

export type AuthUser = { id: string; email: string; displayName: string; emailVerified?: boolean };

export interface AuthRepository extends Pick<TokenProvider, "getToken"> {
  restore(): Promise<AuthUser | null>;
  signIn(input: SignInInput): Promise<AuthUser>;
  register(input: RegisterInput): Promise<AuthUser | null>;
  verifyEmailOtp(input: { email: string; otp: string }): Promise<AuthUser | null>;
  resendVerificationOtp(input: { email: string }): Promise<void>;
  sendRecovery(input: ForgotPasswordInput): Promise<void>;
  resetPassword(input: { token: string; newPassword: string }): Promise<void>;
  signInWithGoogle(returnTo: string): Promise<void>;
  listLinkedProviders(): Promise<string[]>;
  linkGoogle(returnTo: string): Promise<void>;
  signOut(): Promise<void>;
}

export class AuthError extends Error {
  constructor(
    message: string,
    readonly code = "auth/unknown",
    readonly status?: number,
  ) {
    super(message);
    this.name = "AuthError";
  }
}
