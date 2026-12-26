import type { Page } from "@playwright/test";

// Network fixture only: the product always uses the real installed SDK.
export async function installOfflineAuth(page: Page) {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1:5173(?:\/|$))/, (route) => route.abort());
  let signedIn = false;
  let name = "Candidate";
  let email = "candidate@example.com";
  let password: string | null = null;
  let resetUsed = false;
  const meta = { correlationId: "offline-fixture" };
  let profile: { fullName: string; targetRole: string; experienceYears: number; createdAt: string; updatedAt: string } | null = {
    fullName: "Candidate",
    targetRole: "BACKEND",
    experienceYears: 2,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  const cvId = "11111111-1111-4111-8111-111111111111";
  const jdId = "22222222-2222-4222-8222-222222222222";
  const interviewId = "33333333-3333-4333-8333-333333333333";
  const cvs: Array<{
    id: string;
    originalFileName: string;
    fileType: "PDF" | "DOCX";
    fileSizeBytes: number;
    parseStatus: "PROCESSING" | "READY" | "FAILED";
    parseErrorCode: string | null;
    createdAt: string;
  }> = [];

  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const method = route.request().method();
    if (path === "/api/v1/users/me/profile" && method === "GET") {
      if (!profile) return route.fulfill({ status: 404, json: { data: null, error: { code: "NOT_FOUND", message: "Profile not found" }, meta } });
      return route.fulfill({ json: { data: profile, error: null, meta } });
    }
    if (path === "/api/v1/users/me/profile" && method === "PUT") {
      const body = route.request().postDataJSON() as { fullName: string; targetRole: string; experienceYears: number };
      const now = new Date().toISOString();
      profile = { ...body, createdAt: profile?.createdAt ?? now, updatedAt: now };
      return route.fulfill({ json: { data: profile, error: null, meta } });
    }
    if (path === "/api/v1/cvs" && method === "GET") {
      return route.fulfill({ json: { data: cvs, error: null, meta } });
    }
    if (path === "/api/v1/cvs" && method === "POST") {
      const rawBody = route.request().postData() ?? "";
      const fileNameMatch = rawBody.match(/filename="([^"]+)"/);
      const originalFileName = fileNameMatch?.[1] ?? "profile.pdf";
      const fileType = originalFileName.toLowerCase().endsWith(".docx") ? ("DOCX" as const) : ("PDF" as const);
      const item = {
        id: cvId,
        originalFileName,
        fileType,
        fileSizeBytes: 12_345,
        parseStatus: "PROCESSING" as const,
        parseErrorCode: null,
        createdAt: new Date().toISOString(),
      };
      cvs.splice(0, cvs.length, item);
      return route.fulfill({ status: 201, json: { data: { ...item, profile: null }, error: null, meta } });
    }
    if (path === `/api/v1/cvs/${cvId}` && method === "GET") {
      const current = cvs.find((item) => item.id === cvId);
      if (!current) {
        return route.fulfill({ status: 404, json: { data: null, error: { code: "NOT_FOUND", message: "CV not found" }, meta } });
      }
      if (current.parseStatus === "PROCESSING") {
        const lower = current.originalFileName.toLowerCase();
        if (lower.includes("scan")) {
          current.parseStatus = "FAILED";
          current.parseErrorCode = "UNSUPPORTED_SCAN";
        } else if (lower.includes("corrupt")) {
          current.parseStatus = "FAILED";
          current.parseErrorCode = "CV_PARSE_FAILED";
        } else {
          current.parseStatus = "READY";
          current.parseErrorCode = null;
        }
      }
      return route.fulfill({ json: { data: { ...current, profile: null }, error: null, meta } });
    }
    if (path.startsWith("/api/v1/cvs/") && method === "DELETE") {
      cvs.splice(0, cvs.length);
      return route.fulfill({ status: 204 });
    }
    if (path === "/api/v1/job-descriptions" && method === "POST") {
      return route.fulfill({
        status: 201,
        json: {
          data: {
            id: jdId,
            title: null,
            summary: { title: "Backend", requiredSkills: [], niceToHave: [], responsibilities: [], seniorityHints: [] },
            createdAt: new Date().toISOString(),
          },
          error: null,
          meta,
        },
      });
    }
    if (path === "/api/v1/interviews" && method === "POST") {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      return route.fulfill({
        status: 201,
        json: {
          data: {
            id: interviewId,
            status: "READY",
            version: 1,
            cvId: body.cvId ?? cvId,
            jdId: body.jdId ?? null,
            role: body.role ?? "BACKEND",
            level: body.level ?? "JUNIOR",
            interviewType: body.interviewType ?? "MIXED",
            durationMinutes: body.durationMinutes ?? 30,
            language: body.language ?? "vi",
            storeAudio: false,
            createdAt: new Date().toISOString(),
          },
          error: null,
          meta,
        },
      });
    }
    return route.fulfill({ status: 404, json: { data: null, error: { code: "NOT_FOUND", message: `Unhandled ${method} ${path}` }, meta } });
  });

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
