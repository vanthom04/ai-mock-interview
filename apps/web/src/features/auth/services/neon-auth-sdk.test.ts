import { afterEach, expect, it, vi } from "vitest";
import { createNeonAuthRepository } from "./neon-auth-repository";

afterEach(() => vi.unstubAllGlobals());

it("uses the installed Neon SDK over mocked HTTP for login, fresh JWT, logout and reload", async () => {
  const user = {
    id: "11111111-1111-4111-8111-111111111111",
    email: "candidate@example.com",
    name: "Candidate",
    emailVerified: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  const jwt = `eyJhbGciOiJFZERTQSJ9.${btoa(JSON.stringify({ sub: user.id, exp: Math.floor(Date.now() / 1000) + 900 }))}.offline-fixture`;
  let signedIn = false;
  let sessionRequests = 0;
  const request = vi.fn(async (input: string | URL | Request) => {
    const url = new URL(
      typeof input === "string" ? input : input instanceof URL ? input.href : input.url,
      "http://localhost:3000",
    );
    if (url.pathname === "/api/auth/sign-in/email" || url.pathname === "/api/auth/sign-up/email") {
      signedIn = true;
      return Response.json({ user, token: "opaque-session-token", redirect: false });
    }
    if (url.pathname === "/api/auth/sign-out") {
      signedIn = false;
      return Response.json({ success: true });
    }
    if (url.pathname === "/api/auth/get-session") {
      sessionRequests++;
      return Response.json(
        signedIn
          ? {
              user,
              session: {
                id: "session-1",
                userId: user.id,
                token: "opaque-session-token",
                expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
                createdAt: user.createdAt,
                updatedAt: user.updatedAt,
              },
            }
          : null,
        { headers: signedIn ? { "set-auth-jwt": jwt } : {} },
      );
    }
    throw new Error(`Unexpected SDK request: ${url.pathname}`);
  });
  vi.stubGlobal("fetch", request);
  const repository = createNeonAuthRepository();
  await expect(repository.signIn({ email: user.email, password: "password123" })).resolves.toMatchObject({
    id: user.id,
  });
  await expect(repository.getToken({ forceRefresh: false })).resolves.toBe(jwt);
  const beforeRefresh = sessionRequests;
  await expect(repository.getToken({ forceRefresh: true })).resolves.toBe(jwt);
  expect(sessionRequests).toBe(beforeRefresh + 1);
  const refreshUrl = String(request.mock.calls.at(-1)?.[0]);
  expect(refreshUrl).toContain("disableCookieCache=true");
  await repository.signOut();
  await expect(createNeonAuthRepository().restore()).resolves.toBeNull();
  await expect(
    repository.register({ email: user.email, displayName: user.name, password: "password123" }),
  ).resolves.toMatchObject({ id: user.id });
  await repository.signOut();
});
