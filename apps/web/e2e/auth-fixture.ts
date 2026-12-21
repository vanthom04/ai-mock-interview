import type { Page } from "@playwright/test";

// Network fixture only: the product always uses the real installed SDK.
export async function installOfflineAuth(page: Page) {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1:5173(?:\/|$))/, (route) => route.abort());
  let signedIn = false;
  let name = "Candidate";
  let email = "candidate@example.com";
  let password: string | null = null;
  let resetUsed = false;
  await page.route("**/api/auth/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const user = {
      id: "11111111-1111-4111-8111-111111111111",
      name,
      email,
      emailVerified: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    if (path === "/api/auth/request-password-reset") return route.fulfill({ json: { status: true } });
    if (path === "/api/auth/reset-password") {
      const input = route.request().postDataJSON() as { token: string; newPassword: string };
      if (input.token !== "offline-reset-fixture" || resetUsed)
        return route.fulfill({ status: 400, json: { code: "INVALID_TOKEN", message: "Invalid token" } });
      resetUsed = true;
      password = input.newPassword;
      return route.fulfill({ json: { status: true } });
    }
    if (path === "/api/auth/sign-in/social") {
      const input = route.request().postDataJSON() as { provider: string; callbackURL: string };
      if (input.provider !== "google") return route.fulfill({ status: 400, json: { message: "Unsupported provider" } });
      signedIn = true;
      const callback = new URL(input.callbackURL);
      callback.searchParams.set("neon_auth_session_verifier", "offline-oauth-fixture");
      return route.fulfill({ json: { redirect: true, url: callback.href } });
    }
    if (path === "/api/auth/get-session") {
      const jwt = `eyJhbGciOiJFZERTQSJ9.${Buffer.from(JSON.stringify({ sub: user.id, exp: Math.floor(Date.now() / 1000) + 900 })).toString("base64url")}.offline-fixture`;
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: signedIn ? { "set-auth-jwt": jwt } : {},
        body: JSON.stringify(
          signedIn
            ? {
                user,
                session: {
                  id: "offline-session",
                  userId: user.id,
                  token: "opaque-session-token",
                  expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
                  createdAt: user.createdAt,
                  updatedAt: user.updatedAt,
                },
              }
            : null,
        ),
      });
    }
    if (path === "/api/auth/sign-in/email" || path === "/api/auth/sign-up/email") {
      const body = route.request().postDataJSON() as { email: string; password: string; name?: string };
      if (
        body.password === "wrong-password" ||
        (path === "/api/auth/sign-in/email" && password !== null && body.password !== password)
      ) {
        return route.fulfill({
          status: 401,
          json: { code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid credentials" },
        });
      }
      email = body.email;
      password = body.password;
      name = body.name ?? name;
      signedIn = true;
      return route.fulfill({
        json: { user: { ...user, email, name }, token: "opaque-session-token", redirect: false },
      });
    }
    if (path === "/api/auth/sign-out") {
      signedIn = false;
      return route.fulfill({ json: { success: true } });
    }
    return route.fulfill({ status: 500, json: { message: `Unexpected fixture endpoint: ${path}` } });
  });
}

export async function signInOffline(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill("candidate@example.com");
  await page.locator('input[name="password"]').fill("password123");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await page.waitForURL(/\/app$/);
}
