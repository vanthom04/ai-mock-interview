"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { resetPasswordSchema } from "../domain/validation";
import { useAuthStore } from "../model/auth-store";
import { Brand } from "@/shared/components/brand";
import { Button } from "@/shared/ui/button";
import { useCopy } from "@/shared/i18n/use-copy";

type Values = { newPassword: string; confirmPassword: string };

export function ResetPasswordForm() {
  const t = useCopy();
  const reset = useAuthStore((state) => state.resetPassword);
  const pending = useAuthStore((state) => state.pending);
  const [token, setToken] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [done, setDone] = useState(false);
  const [failed, setFailed] = useState(false);
  const consumed = useRef(false);
  const form = useForm<Values>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { newPassword: "", confirmPassword: "" },
  });
  useEffect(() => {
    if (consumed.current) return;
    consumed.current = true;
    const params = new URLSearchParams(window.location.search);
    // Consume the email link once; keep its token only in component memory.
    setToken(params.has("error") ? null : params.get("token"));
    window.history.replaceState(window.history.state, "", window.location.pathname);
    setReady(true);
  }, []);
  async function submit(values: Values) {
    if (!token) return;
    setFailed(false);
    try {
      await reset({ token, newPassword: values.newPassword });
      setToken(null);
      form.reset();
      setDone(true);
    } catch {
      setFailed(true);
    }
  }
  return (
    <main className="grid min-h-dvh place-items-center bg-background px-5 py-10">
      <div className="w-full max-w-[460px]">
        <div className="mb-6 flex justify-center">
          <Brand />
        </div>
        <section className="rounded-2xl border border-outline-variant/30 bg-white p-6 shadow-sm">
          <h1 className="text-2xl font-semibold">{t("resetPasswordTitle")}</h1>
          {!ready ? (
            <p role="status" className="mt-4">
              {t("loading")}
            </p>
          ) : done ? (
            <p role="status" className="mt-4">
              {t("resetPasswordDone")}
            </p>
          ) : !token ? (
            <p role="alert" className="mt-4 text-error">
              {t("resetLinkInvalid")}
            </p>
          ) : (
            <form className="mt-6 space-y-4" onSubmit={form.handleSubmit(submit)}>
              <label className="block text-sm">
                {t("newPassword")}
                <input
                  className="auth-input mt-2"
                  type="password"
                  autoComplete="new-password"
                  placeholder={t("newPasswordPlaceholder")}
                  {...form.register("newPassword")}
                />
              </label>
              {form.formState.errors.newPassword && (
                <p role="alert" className="text-sm text-error">
                  {form.formState.errors.newPassword.message}
                </p>
              )}
              <label className="block text-sm">
                {t("confirmPassword")}
                <input
                  className="auth-input mt-2"
                  type="password"
                  autoComplete="new-password"
                  placeholder={t("confirmPasswordPlaceholder")}
                  {...form.register("confirmPassword")}
                />
              </label>
              {form.formState.errors.confirmPassword && (
                <p role="alert" className="text-sm text-error">
                  {form.formState.errors.confirmPassword.message}
                </p>
              )}
              {failed && (
                <p role="alert" className="text-sm text-error">
                  {t("resetPasswordFailed")}
                </p>
              )}
              <Button type="submit" className="w-full" busy={pending}>
                {t("resetPasswordSubmit")}
              </Button>
            </form>
          )}
          {ready && !done && (
            <Link className="mt-5 block text-sm text-primary underline" href="/forgot-password">
              {t("requestNewLink")}
            </Link>
          )}
          <Link className="mt-5 block text-sm text-primary underline" href="/login">
            {t("signInLink")}
          </Link>
        </section>
      </div>
    </main>
  );
}
