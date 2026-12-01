import type { AuthRepository, AuthUser } from "../domain/auth-repository";
import type { ForgotPasswordInput, RegisterInput, SignInInput } from "../domain/validation";

const STORAGE_KEY = "interviewlab.mock-auth.v1";
const pause = (milliseconds: number) => new Promise((resolve) => window.setTimeout(resolve, milliseconds));

export class MockAuthRepository implements AuthRepository {
  async restore(): Promise<AuthUser | null> {
    await pause(120);
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as AuthUser) : null;
    } catch {
      return null;
    }
  }

  async signIn({ email }: SignInInput): Promise<AuthUser> {
    await pause(480);
    if (email.toLowerCase().includes("error")) throw new Error("Sign-in failed. Check the email and try again.");
    const user = { id: `demo-${email.toLowerCase()}`, email, displayName: email.split("@")[0].replace(/[._-]/g, " ") || "Candidate" };
    this.save(user);
    return user;
  }

  async register({ displayName, email }: RegisterInput): Promise<AuthUser> {
    await pause(520);
    if (email.toLowerCase().includes("error")) throw new Error("Registration failed. Try another email.");
    const user = { id: `demo-${email.toLowerCase()}`, email, displayName };
    this.save(user);
    return user;
  }

  async sendRecovery({ email }: ForgotPasswordInput): Promise<void> {
    await pause(420);
    if (email.toLowerCase().includes("error")) throw new Error("We couldn't send the recovery link. Please retry.");
  }

  async signOut(): Promise<void> {
    await pause(100);
    localStorage.removeItem(STORAGE_KEY);
  }

  private save(user: AuthUser) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
  }
}
