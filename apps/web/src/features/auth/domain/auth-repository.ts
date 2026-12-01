import type { ForgotPasswordInput, RegisterInput, SignInInput } from "./validation";

export type AuthUser = { id: string; email: string; displayName: string };

export interface AuthRepository {
  restore(): Promise<AuthUser | null>;
  signIn(input: SignInInput): Promise<AuthUser>;
  register(input: RegisterInput): Promise<AuthUser>;
  sendRecovery(input: ForgotPasswordInput): Promise<void>;
  signOut(): Promise<void>;
}

export class AuthError extends Error {
  constructor(message: string, readonly code = "auth/unknown") {
    super(message);
    this.name = "AuthError";
  }
}
