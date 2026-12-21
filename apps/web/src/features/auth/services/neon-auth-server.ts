import { createNeonAuth } from "@neon/auth/next/server";

let auth: ReturnType<typeof createNeonAuth> | undefined;

export function getNeonAuth() {
  if (auth) return auth;
  const baseUrl = process.env.NEON_AUTH_BASE_URL;
  const secret = process.env.NEON_AUTH_COOKIE_SECRET;
  if (!baseUrl || !secret || secret.length < 32) {
    throw new Error("Configure NEON_AUTH_BASE_URL and NEON_AUTH_COOKIE_SECRET (32+ characters) on the web server.");
  }
  auth = createNeonAuth({ baseUrl, cookies: { secret }, logLevel: "silent" });
  return auth;
}
