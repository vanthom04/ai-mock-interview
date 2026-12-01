"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, type Resolver } from "react-hook-form";
import { useState } from "react";
import { ArrowLeft, Eye, EyeOff, KeyRound, Mail, UserRound } from "lucide-react";
import { forgotPasswordSchema, registerSchema, signInSchema } from "../domain/validation";
import { useAuthStore } from "../model/auth-store";
import { Button } from "@/shared/ui/button";
import { useCopy } from "@/shared/i18n/use-copy";
import { Brand } from "@/shared/components/brand";

type AuthMode = "signIn" | "register" | "forgot";
type FormValues = { email: string; password?: string; displayName?: string };

export function AuthForm({ mode }: { mode: AuthMode }) {
  const t = useCopy();
  const router = useRouter();
  const submit = useAuthStore((state) => state.signIn);
  const createAccount = useAuthStore((state) => state.register);
  const recover = useAuthStore((state) => state.recover);
  const pending = useAuthStore((state) => state.pending);
  const repositoryError = useAuthStore((state) => state.error);
  const [visiblePassword, setVisiblePassword] = useState(false);
  const [recoverySent, setRecoverySent] = useState(false);
  const schema = mode === "register" ? registerSchema : mode === "forgot" ? forgotPasswordSchema : signInSchema;
  const form = useForm<FormValues>({ resolver: zodResolver(schema) as Resolver<FormValues>, defaultValues: { email: "", password: "", displayName: "" }, mode: "onBlur" });
  const title = mode === "signIn" ? t("authSignIn") : mode === "register" ? t("authRegister") : t("authForgot");

  async function onSubmit(values: FormValues) {
    try {
      if (mode === "forgot") {
        await recover({ email: values.email });
        setRecoverySent(true);
        return;
      }
      if (mode === "register") {
        await createAccount({ email: values.email, password: values.password ?? "", displayName: values.displayName ?? "" });
      } else {
        await submit({ email: values.email, password: values.password ?? "" });
      }
      const params = new URLSearchParams(window.location.search);
      const intended = params.get("from");
      router.replace(intended?.startsWith("/app") ? intended : "/app");
    } catch (error) {
      form.setError("root", { message: error instanceof Error ? error.message : "Please try again." });
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-[radial-gradient(ellipse_at_50%_20%,#edf1ff_0%,#faf8ff_58%)] px-5 py-10">
      <div className="w-full max-w-[460px]">
        <div className="mb-6 flex justify-center"><Brand /></div>
        <div className="rounded-2xl border border-outline-variant/30 bg-white p-6 shadow-[0_12px_36px_rgba(19,27,46,0.08)] sm:p-8">
          <h1 className="text-[26px] font-semibold leading-tight tracking-[-.02em]">{title}</h1><p className="mt-2 text-sm leading-6 text-on-surface-variant">{t("authSubtitle")}</p>
          {mode === "signIn" && <p className="mt-4 rounded-lg bg-surface-container-low px-3 py-2.5 text-xs leading-5 text-on-surface-variant">{t("authAccountHint")}</p>}
          {recoverySent ? <div role="status" className="mt-6 rounded-xl border border-tertiary/20 bg-tertiary/5 p-4 text-sm leading-6 text-on-surface"><p className="font-semibold text-tertiary">{t("recoverySent")}</p><Link className="mt-4 inline-flex items-center gap-2 text-primary hover:underline" href="/login"><ArrowLeft aria-hidden className="size-4" />{t("signInLink")}</Link></div> : <form className="mt-6 space-y-4" noValidate onSubmit={form.handleSubmit(onSubmit)}>
            {mode === "register" && <Field label={t("name")} icon={<UserRound aria-hidden className="size-4" />} error={form.formState.errors.displayName?.message}><input autoComplete="name" {...form.register("displayName")} placeholder={t("name")} className="auth-input" /></Field>}
            <Field label={t("email")} icon={<Mail aria-hidden className="size-4" />} error={form.formState.errors.email?.message}><input autoComplete="email" inputMode="email" type="email" {...form.register("email")} placeholder="you@example.com" className="auth-input" /></Field>
            {mode !== "forgot" && <Field label={t("password")} icon={<KeyRound aria-hidden className="size-4" />} error={form.formState.errors.password?.message}><div className="relative"><input autoComplete={mode === "register" ? "new-password" : "current-password"} type={visiblePassword ? "text" : "password"} {...form.register("password")} placeholder="••••••••" className="auth-input pr-12" /><button type="button" onClick={() => setVisiblePassword((value) => !value)} aria-label={visiblePassword ? t("hidePassword") : t("showPassword")} className="absolute inset-y-0 right-1 grid w-10 place-items-center rounded-lg text-outline hover:text-on-surface">{visiblePassword ? <EyeOff aria-hidden className="size-4" /> : <Eye aria-hidden className="size-4" />}</button></div></Field>}
            {(form.formState.errors.root?.message || repositoryError) && <p role="alert" className="rounded-lg bg-error/5 px-3 py-2 text-xs leading-5 text-error">{form.formState.errors.root?.message ?? repositoryError}</p>}
            {mode === "signIn" && <div className="-mt-1 text-right"><Link href="/forgot-password" className="text-xs font-medium text-primary hover:underline">{t("forgotPassword")}</Link></div>}
            <Button className="w-full" size="lg" type="submit" busy={pending}>{mode === "forgot" ? t("sendRecovery") : mode === "register" ? t("register") : t("signIn")}</Button>
          </form>}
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
