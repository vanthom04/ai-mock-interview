import { expect, test } from "@playwright/test";

// No HTTP fixture here: verify the actual Next route wins over the Fastify fallback.
// Run against the credential-free local demo, where the SDK must fail closed with 503.
test("real Next auth route is not rewritten to Fastify", async ({ request }) => {
  const response = await request.get("/api/auth/get-session");
  expect(response.status()).toBe(503);
  expect(await response.json()).toEqual({ message: "Authentication is currently unavailable." });
  expect(response.headers()["cache-control"]).toBe("no-store");
});
