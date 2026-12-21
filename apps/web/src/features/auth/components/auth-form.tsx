"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, type Resolver } from "react-hook-form";
import { Suspense, useEffect, useState, type FormEvent } from "react";
import { safeAppPath } from "../domain/auth-redirect";
import { ArrowLeft, Eye, EyeOff, KeyRound, Mail, ShieldCheck, UserRound } from "lucide-react";
import { AuthError } from "../domain/auth-repository";
import { forgotPasswordSchema, registerSchema, signInSchema } from "../domain/validation";
import { useAuthStore } from "../model/auth-store";
import { Button } from "@/shared/ui/button";
import { useCopy } from "@/shared/i18n/use-copy";
import { Brand } from "@/shared/components/brand";
import { GoogleIcon } from "@/shared/components/google-icon";

type AuthMode = "signIn" | "register" | "forgot";
type FormValues = { email: string; password?: string; displayName?: string };
const OTP_RESEND_COOLDOWN_SECONDS = 60;

function isCancelledOAuthError(code: string | null) {
  const normalized = code?.toLowerCase();
  return normalized === "access_denied" || normalized === "user_cancelled";
}

function isEmailNotVerifiedError(error: unknown) {
  if (
    error instanceof AuthError &&
    (error.code === "EMAIL_NOT_VERIFIED" || error.code === "EMAIL_VERIFICATION_REQUIRED")
  ) {
    return true;
  }
  if (
    error instanceof Error &&
    /email.*(not.*verified|verification.*required)|verify.*email/i.test(error.message)
  ) {
    return true;
  }
  return false;
}

function isInvalidCredentialsError(error: unknown) {
  if (error instanceof AuthError && error.code === "INVALID_EMAIL_OR_PASSWORD") return true;
  if (error instanceof Error && /invalid email or password/i.test(error.message)) return true;
  return false;
}

export function AuthForm({ mode }: { mode: AuthMode }) {
  return <Suspense fallback={<main className="min-h-dvh bg-background" />}><AuthFormContent mode={mode} /></Suspense>;
}

function AuthFormContent({ mode }: { mode: AuthMode }) {
  const t = useCopy();
  const router = useRouter();
  const search = useSearchParams();
  const submit = useAuthStore((state) => state.signIn);
  const createAccount = useAuthStore((state) => state.register);
  const verifyOtp = useAuthStore((state) => state.verifyEmailOtp);
  const resendOtp = useAuthStore((state) => state.resendVerificationOtp);
  const recover = useAuthStore((state) => state.recover);
  const googleSignIn = useAuthStore((state) => state.signInWithGoogle);
  const pending = useAuthStore((state) => state.pending);
  const repositoryError = useAuthStore((state) => state.error);
  const [visiblePassword, setVisiblePassword] = useState(false);
  const [recoverySent, setRecoverySent] = useState(false);
  const [verificationEmail, setVerificationEmail] = useState<string | null>(null);
  const [verificationReason, setVerificationReason] = useState<"register" | "unverified" | null>(null);
  const [otpCode, setOtpCode] = useState("");
  const [otpError, setOtpError] = useState<string | null>(null);
  const [otpResent, setOtpResent] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [emailVerifiedNotice, setEmailVerifiedNotice] = useState(false);
  const [googleError, setOauthError] = useState(false);
  const [dismissCallbackError, setDismissCallbackError] = useState(false);

  const callbackErrorCode = !dismissCallbackError && search.has("oauthError") ? search.get("error") : null;
  const callbackHasError = !dismissCallbackError && search.has("oauthError") && !isCancelledOAuthError(callbackErrorCode);
  const isAccountNotLinked = callbackHasError && callbackErrorCode?.toLowerCase() === "account_not_linked";
  const oauthError = googleError || callbackHasError;

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setTimeout(() => {
      setResendCooldown((seconds) => Math.max(0, seconds - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  async function google() {
    setOauthError(false);
    setDismissCallbackError(true);
    setEmailVerifiedNotice(false);
    form.clearErrors("root");
    try {
      await googleSignIn(safeAppPath(new URLSearchParams(window.location.search).get("from")));
    } catch { setOauthError(true); }
  }
  const schema = mode === "register" ? registerSchema : mode === "forgot" ? forgotPasswordSchema : signInSchema;
  const form = useForm<FormValues>({ resolver: zodResolver(schema) as Resolver<FormValues>, defaultValues: { email: "", password: "", displayName: "" }, mode: "onBlur" });
  const title = mode === "signIn" ? t("authSignIn") : mode === "register" ? t("authRegister") : t("authForgot");

  async function onSubmit(values: FormValues) {
    setVerificationEmail(null);
    setVerificationReason(null);
    setEmailVerifiedNotice(false);
    setOauthError(false);
    setDismissCallbackError(true);
    try {
      if (mode === "forgot") {
        await recover({ email: values.email });
        setRecoverySent(true);
        return;
      }
      if (mode === "register") {
        await createAccount({ email: values.email, password: values.password ?? "", displayName: values.displayName ?? "" });
        if (!useAuthStore.getState().user) {
          setVerificationEmail(values.email);
          setVerificationReason("register");
          setOtpCode("");
          setOtpError(null);
          setOtpResent(false);
          setResendCooldown(OTP_RESEND_COOLDOWN_SECONDS);
          return;
        }
      } else {
        await submit({ email: values.email, password: values.password ?? "" });
      }
      const params = new URLSearchParams(window.location.search);
      const intended = params.get("from");
      router.replace(safeAppPath(intended));
    } catch (error) {
      if (mode === "signIn" && isEmailNotVerifiedError(error)) {
        useAuthStore.getState().clearError();
        setVerificationEmail(values.email);
        setVerificationReason("unverified");
        setOtpCode("");
        setOtpError(null);
        setOtpResent(false);
        setResendCooldown(0);
        return;
      }
      form.setError("root", {
        message:
          mode === "signIn" && isInvalidCredentialsError(error)
            ? t("invalidEmailOrPassword")
            : error instanceof Error
              ? error.message
              : "Please try again.",
      });
    }
  }

  async function onVerifyOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!verificationEmail) return;
    const trimmed = otpCode.trim();
    if (!trimmed) {
      setOtpError(t("otpRequired"));
      return;
    }
    setOtpError(null);
    setOtpResent(false);
    try {
      const user = await verifyOtp({ email: verificationEmail, otp: trimmed });
      if (user) {
        const params = new URLSearchParams(window.location.search);
        router.replace(safeAppPath(params.get("from")));
        return;
      }
      const verifiedEmail = verificationEmail;
      setVerificationEmail(null);
      setVerificationReason(null);
      setOtpCode("");
      setEmailVerifiedNotice(true);
      form.setValue("email", verifiedEmail);
      form.setValue("password", "");
      if (mode === "register") {
        router.replace("/login");
      }
    } catch (error) {
      setOtpError(error instanceof Error ? error.message : "Verification failed.");
    }
  }

  async function onResendOtp() {
    if (!verificationEmail || resendCooldown > 0) return;
    setOtpError(null);
    setOtpResent(false);
    try {
      await resendOtp({ email: verificationEmail });
      setOtpResent(true);
      setResendCooldown(OTP_RESEND_COOLDOWN_SECONDS);
    } catch (error) {
      setOtpError(error instanceof Error ? error.message : "Unable to resend verification code.");
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-[radial-gradient(ellipse_at_50%_20%,#edf1ff_0%,#faf8ff_58%)] px-5 py-10">
      <div className="w-full max-w-[460px]">
        <div className="mb-6 flex justify-center"><Brand /></div>
        <div className="rounded-2xl border border-outline-variant/30 bg-white p-6 shadow-[0_12px_36px_rgba(19,27,46,0.08)] sm:p-8">
          <h1 className="text-[26px] font-semibold leading-tight tracking-[-.02em]">{title}</h1><p className="mt-2 text-sm leading-6 text-on-surface-variant">{t("authSubtitle")}</p>
          {emailVerifiedNotice && <p role="status" className="mt-4 rounded-lg border border-tertiary/20 bg-tertiary/5 px-3 py-2 text-sm text-tertiary">{t("emailVerifiedSignIn")}</p>}
          {oauthError && (
            <div role="alert" className="mt-4 rounded-lg bg-error/5 px-3 py-2.5 text-sm text-error">
              <p>{isAccountNotLinked ? t("oauthAccountNotLinked") : t("googleSignInFailed")}</p>
              {isAccountNotLinked && (
                <Link href="/forgot-password" className="mt-1.5 inline-block text-xs font-semibold text-primary hover:underline">
                  {t("forgotPassword")}
                </Link>
              )}
            </div>
          )}
          {verificationEmail ? (
            <form className="mt-5 space-y-4" noValidate onSubmit={(event) => void onVerifyOtp(event)}>
              <p role="status" className="rounded-xl border border-tertiary/20 bg-tertiary/5 p-3.5 text-sm leading-6 text-on-surface">
                {verificationReason === "register" ? t("verifyEmailNotice") : t("emailNotVerifiedNotice")}
                <span className="mt-1 block text-xs font-medium text-on-surface-variant">{verificationEmail}</span>
              </p>
              {otpResent && <p className="text-xs font-medium text-tertiary">{t("otpSentNotice")}</p>}
              <Field label={t("otpLabel")} icon={<ShieldCheck aria-hidden className="size-4" />} error={otpError ?? undefined}>
                <input
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={otpCode}
                  onChange={(event) => setOtpCode(event.target.value)}
                  placeholder={t("otpPlaceholder")}
                  className="auth-input"
                />
              </Field>
              <Button className="w-full" size="lg" type="submit" busy={pending}>{t("verifyEmailAction")}</Button>
              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  disabled={pending || resendCooldown > 0}
                  onClick={() => void onResendOtp()}
                  className="font-semibold text-primary hover:underline disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {resendCooldown > 0 ? `${t("resendOtpCooldown")} ${resendCooldown}s` : t("resendOtp")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    useAuthStore.getState().clearError();
                    setVerificationEmail(null);
                    setVerificationReason(null);
                    setOtpError(null);
                  }}
                  className="text-on-surface-variant hover:underline"
                >
                  {t("back")}
                </button>
              </div>
            </form>
          ) : (
            <>
              {mode !== "forgot" && (
                <>
                  <Button type="button" variant="secondary" className="mt-5 w-full" busy={pending} icon={<GoogleIcon />} onClick={() => void google()}>
                    {t("googleSignIn")}
                  </Button>
                  <div className="mt-5 flex items-center gap-3 text-xs text-on-surface-variant">
                    <span className="h-px flex-1 bg-outline-variant/40" />
                    <span>{t("authDivider")}</span>
                    <span className="h-px flex-1 bg-outline-variant/40" />
                  </div>
                </>
              )}
              {recoverySent ? <div role="status" className="mt-6 rounded-xl border border-tertiary/20 bg-tertiary/5 p-4 text-sm leading-6 text-on-surface"><p className="font-semibold text-tertiary">{t("recoverySent")}</p><Link className="mt-4 inline-flex items-center gap-2 text-primary hover:underline" href="/login"><ArrowLeft aria-hidden className="size-4" />{t("signInLink")}</Link></div> : <form className="mt-5 space-y-4" noValidate onSubmit={form.handleSubmit(onSubmit)}>
                {mode === "register" && <Field label={t("name")} icon={<UserRound aria-hidden className="size-4" />} error={form.formState.errors.displayName?.message}><input autoComplete="name" {...form.register("displayName")} placeholder={t("namePlaceholder")} className="auth-input" /></Field>}
                <Field label={t("email")} icon={<Mail aria-hidden className="size-4" />} error={form.formState.errors.email?.message}><input autoComplete="email" inputMode="email" type="email" {...form.register("email")} placeholder={t("emailPlaceholder")} className="auth-input" /></Field>
                {mode !== "forgot" && <Field label={t("password")} icon={<KeyRound aria-hidden className="size-4" />} error={form.formState.errors.password?.message}><div className="relative"><input autoComplete={mode === "register" ? "new-password" : "current-password"} type={visiblePassword ? "text" : "password"} {...form.register("password")} placeholder={mode === "register" ? t("newPasswordPlaceholder") : t("passwordPlaceholder")} className="auth-input pr-12" /><button type="button" onClick={() => setVisiblePassword((value) => !value)} aria-label={visiblePassword ? t("hidePassword") : t("showPassword")} className="absolute inset-y-0 right-1 grid w-10 place-items-center rounded-lg text-outline hover:text-on-surface">{visiblePassword ? <EyeOff aria-hidden className="size-4" /> : <Eye aria-hidden className="size-4" />}</button></div></Field>}
                {!oauthError && (form.formState.errors.root?.message || repositoryError) && <p role="alert" className="rounded-lg bg-error/5 px-3 py-2 text-xs leading-5 text-error">{form.formState.errors.root?.message ?? repositoryError}</p>}
                {mode === "signIn" && <div className="-mt-1 text-right"><Link href="/forgot-password" className="text-xs font-medium text-primary hover:underline">{t("forgotPassword")}</Link></div>}
                <Button className="w-full" size="lg" type="submit" busy={pending}>{mode === "forgot" ? t("sendRecovery") : mode === "register" ? t("register") : t("signIn")}</Button>
              </form>}
            </>
          )}
          {mode !== "forgot" && <p className="mt-6 text-center text-xs text-on-surface-variant">{mode === "register" ? t("hasAccount") : t("noAccount")} <Link className="font-semibold text-primary hover:underline" href={mode === "register" ? "/login" : "/register"}>{mode === "register" ? t("signInLink") : t("createAccount")}</Link></p>}
          {mode === "forgot" && !recoverySent && <p className="mt-6 text-center text-xs text-on-surface-variant"><Link className="font-semibold text-primary hover:underline" href="/login">{t("signInLink")}</Link></p>}
        </div>
        <p className="mt-5 text-center text-[11px] leading-5 text-on-surface-variant">{t("welcomePrivacy")}</p>
      </div>
    </main>
  );
}

function Field({ label, icon, error, children }: { label: string; icon: React.ReactNode; error?: string; children: React.ReactNode }) {
  return <label className="block"><span className="mb-1.5 flex items-center gap-2 text-xs font-semibold text-on-surface"><span className="text-outline">{icon}</span>{label}</span>{children}{error && <span role="alert" className="mt-1 block text-[11px] text-error">{error}</span>}</label>;
}
