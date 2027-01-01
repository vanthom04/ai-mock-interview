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
  const turn1Id = "44444444-4444-4444-8444-444444444444";
  const turn2Id = "55555555-5555-4555-8555-555555555555";
  let interviewState: {
    id: string;
    status: "DRAFT" | "READY" | "IN_PROGRESS" | "COMPLETING" | "COMPLETED" | "FAILED" | "CANCELLED";
    role: string;
    level: string;
    interviewType: string;
    durationMinutes: number;
    maxQuestions: number;
    language: string;
    startedAt: string | null;
    endsAt: string | null;
    endedAt: string | null;
    endReason: "USER_STOPPED" | "TIME_LIMIT" | "MAX_QUESTIONS" | "SYSTEM_ERROR" | null;
    turns: Array<{
      id: string;
      sequenceNo: number;
      mainQuestionNo: number;
      kind: "MAIN" | "FOLLOW_UP";
      status: "AWAITING_ANSWER" | "ANSWERED" | "SILENT" | "INTERRUPTED";
      questionText: string;
      answerText: string | null;
      askedAt: string;
      answeredAt: string | null;
    }>;
  } | null = null;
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
      const now = new Date().toISOString();
      interviewState = {
        id: interviewId,
        status: "READY",
        role: String(body.role ?? "BACKEND"),
        level: String(body.level ?? "JUNIOR"),
        interviewType: String(body.interviewType ?? "MIXED"),
        durationMinutes: Number(body.durationMinutes ?? 30),
        maxQuestions: 8,
        language: String(body.language ?? "vi"),
        startedAt: null,
        endsAt: null,
        endedAt: null,
        endReason: null,
        turns: [],
      };
      return route.fulfill({
        status: 201,
        json: {
          data: {
            id: interviewState.id,
            status: interviewState.status,
            version: 1,
            cvId: String(body.cvId ?? cvId),
            jdId: body.jdId ? String(body.jdId) : null,
            role: interviewState.role,
            level: interviewState.level,
            interviewType: interviewState.interviewType,
            durationMinutes: interviewState.durationMinutes,
            language: interviewState.language,
            storeAudio: false,
            createdAt: now,
          },
          error: null,
          meta,
        },
      });
    }
    if (path === `/api/v1/interviews/${interviewId}` && method === "GET") {
      if (!interviewState) {
        return route.fulfill({ status: 404, json: { data: null, error: { code: "NOT_FOUND", message: "Interview not found" }, meta } });
      }
      return route.fulfill({ json: { data: interviewState, error: null, meta } });
    }
    if (path === `/api/v1/interviews/${interviewId}/start` && method === "POST") {
      if (!interviewState) {
        return route.fulfill({ status: 404, json: { data: null, error: { code: "NOT_FOUND", message: "Interview not found" }, meta } });
      }
      const now = Date.now();
      const startedAt = new Date(now).toISOString();
      const endsAt = new Date(now + interviewState.durationMinutes * 60_000).toISOString();
      interviewState = {
        ...interviewState,
        status: "IN_PROGRESS",
        startedAt,
        endsAt,
        turns: [
          {
            id: turn1Id,
            sequenceNo: 1,
            mainQuestionNo: 1,
            kind: "MAIN",
            status: "AWAITING_ANSWER",
            questionText: `Hãy chia sẻ kinh nghiệm thực tế của bạn ở vị trí ${interviewState.role}.`,
            answerText: null,
            askedAt: startedAt,
            answeredAt: null,
          },
        ],
      };
      return route.fulfill({ json: { data: interviewState, error: null, meta } });
    }
    const answerMatch = path.match(/^\/api\/v1\/interviews\/([^/]+)\/turns\/([^/]+)\/answer$/);
    if (answerMatch && answerMatch[1] === interviewId && method === "POST") {
      if (!interviewState) {
        return route.fulfill({ status: 404, json: { data: null, error: { code: "NOT_FOUND", message: "Interview not found" }, meta } });
      }
      const body = route.request().postDataJSON() as { answerText: string };
      const now = new Date().toISOString();
      const answeredTurn = interviewState.turns.find((t) => t.id === answerMatch[2]);
      if (answeredTurn) {
        answeredTurn.status = "ANSWERED";
        answeredTurn.answerText = body.answerText;
        answeredTurn.answeredAt = now;
      }
      const nextTurn = {
        id: turn2Id,
        sequenceNo: interviewState.turns.length + 1,
        mainQuestionNo: interviewState.turns.length + 1,
        kind: "MAIN" as const,
        status: "AWAITING_ANSWER" as const,
        questionText: "Bạn đã đo lường hiệu quả của giải pháp đó như thế nào?",
        answerText: null,
        askedAt: now,
        answeredAt: null,
      };
      interviewState = {
        ...interviewState,
        turns: [...interviewState.turns, nextTurn],
      };
      return route.fulfill({ json: { data: interviewState, error: null, meta } });
    }
    if (path === `/api/v1/interviews/${interviewId}/next-question` && method === "POST") {
      if (!interviewState) {
        return route.fulfill({ status: 404, json: { data: null, error: { code: "NOT_FOUND", message: "Interview not found" }, meta } });
      }
      return route.fulfill({ json: { data: interviewState, error: null, meta } });
    }
    if (path === `/api/v1/interviews/${interviewId}/finish` && method === "POST") {
      if (!interviewState) {
        return route.fulfill({ status: 404, json: { data: null, error: { code: "NOT_FOUND", message: "Interview not found" }, meta } });
      }
      const endedAt = new Date().toISOString();
      interviewState = {
        ...interviewState,
        status: "COMPLETING",
        endedAt,
        endReason: "USER_STOPPED",
      };
      return route.fulfill({ json: { data: interviewState, error: null, meta } });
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
