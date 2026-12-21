import { createAuthClient } from "@neon/auth/next";
import { AuthError, type AuthRepository, type AuthUser } from "../domain/auth-repository";
import { safeAppPath } from "../domain/auth-redirect";

type NeonClient = ReturnType<typeof createAuthClient>;
type SessionUser = { id: string; email: string; name: string; emailVerified?: boolean };
const toUser = (user: SessionUser): AuthUser => ({
  id: user.id,
  email: user.email,
  displayName: user.name,
  emailVerified: user.emailVerified === true,
});

export function createNeonAuthRepository(clientFactory: () => NeonClient = createAuthClient): AuthRepository {
  let client: NeonClient | undefined;
  const sdk = () => (client ??= clientFactory());
  const session = async (forceRefresh = false) => {
    const { data, error } = await sdk().getSession({
      query: { disableCookieCache: forceRefresh },
      fetchOptions: {
        retry: 0,
        // Both the SDK memory cache and the Next server cookie cache must be bypassed.
        ...(forceRefresh ? { headers: { "X-Force-Fetch": "true" } } : {}),
      },
    });
    if (error?.status === 401) return null;
    if (error) throw new AuthError(error.message ?? "Unable to restore session.", error.code);
    return data;
  };
  return {
    async restore() {
      const data = await session();
      return data?.user ? toUser(data.user) : null;
    },
    async getToken({ forceRefresh }) {
      return (await session(forceRefresh))?.session.token ?? null;
    },
    async signIn(input) {
      const { error } = await sdk().signIn.email(input, { retry: 0 });
      if (error) throw new AuthError(error.message ?? "Sign-in failed.", error.code, error.status);
      const data = await session(true);
      if (!data?.user) throw new AuthError("Please verify your email and sign in again.", "EMAIL_NOT_VERIFIED");
      return toUser(data.user);
    },
    async register({ displayName, ...input }) {
      const { error } = await sdk().signUp.email({ ...input, name: displayName }, { retry: 0 });
      if (error) throw new AuthError(error.message ?? "Registration failed.", error.code, error.status);
      const data = await session(true);
      return data?.user ? toUser(data.user) : null;
    },
    async verifyEmailOtp({ email, otp }) {
      const { error } = await sdk().emailOtp.verifyEmail({ email, otp }, { retry: 0 });
      if (error) throw new AuthError(error.message ?? "Invalid or expired verification code.", error.code, error.status);
      // Verify actual session instead of assuming verifyEmail auto-signs the user in.
      const data = await session(true);
      return data?.user ? toUser(data.user) : null;
    },
    async resendVerificationOtp({ email }) {
      const { error } = await sdk().emailOtp.sendVerificationOtp(
        { email, type: "email-verification" },
        { retry: 0 },
      );
      if (error) throw new AuthError(error.message ?? "Unable to send verification code.", error.code, error.status);
    },
    async signOut() {
      const { error } = await sdk().signOut({}, { retry: 0 });
      if (error) throw new AuthError(error.message ?? "Sign-out failed.", error.code, error.status);
    },
    async sendRecovery({ email }) {
      const { error } = await sdk().requestPasswordReset(
        {
          email,
          redirectTo: new URL("/reset-password", window.location.origin).href,
        },
        { retry: 0 },
      );
      if (error) throw new AuthError("Unable to request password recovery. Please retry.", error.code, error.status);
    },
    async resetPassword(input) {
      const { error } = await sdk().resetPassword(input, { retry: 0 });
      if (error) throw new AuthError("Unable to reset password. Request a new link and try again.", error.code, error.status);
    },
    async signInWithGoogle(returnTo) {
      const callback = new URL("/auth/callback", window.location.origin);
      callback.searchParams.set("from", safeAppPath(returnTo));
      const { error } = await sdk().signIn.social(
        {
          provider: "google",
          callbackURL: callback.href,
          newUserCallbackURL: callback.href,
          errorCallbackURL: new URL("/login?oauthError=1", window.location.origin).href,
        },
        { retry: 0 },
      );
      if (error) throw new AuthError("Unable to start Google sign-in. Please retry.", error.code, error.status);
    },
    async listLinkedProviders() {
      const { data, error } = await sdk().listAccounts({ fetchOptions: { retry: 0 } });
      if (error) throw new AuthError(error.message ?? "Unable to load linked accounts.", error.code, error.status);
      return (data ?? []).map((account) => account.providerId);
    },
    async linkGoogle(returnTo) {
      const callback = new URL(safeAppPath(returnTo), window.location.origin);
      const errorCallback = new URL("/app/profile?linkError=1", window.location.origin);
      const { error } = await sdk().linkSocial(
        {
          provider: "google",
          callbackURL: callback.href,
          errorCallbackURL: errorCallback.href,
        },
        { retry: 0 },
      );
      if (error) throw new AuthError(error.message ?? "Unable to link Google account.", error.code, error.status);
    },
  };
}
