import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET, POST } from "./route";
import { getNeonAuth } from "@/features/auth/services/neon-auth-server";

vi.mock("@/features/auth/services/neon-auth-server", () => ({ getNeonAuth: vi.fn() }));
beforeEach(() => vi.resetAllMocks());

describe("Next SDK auth proxy", () => {
  it.each(["GET", "POST"])("forwards %s to the SDK handler without caching", async (method) => {
    const handler = vi.fn().mockResolvedValue(Response.json({ success: true }));
    vi.mocked(getNeonAuth).mockReturnValue({
      handler: () => ({ GET: handler, POST: handler }),
    } as unknown as ReturnType<typeof getNeonAuth>);
    const request = new NextRequest("http://localhost/api/auth/get-session", { method });
    const context = { params: Promise.resolve({ path: ["get-session"] }) };
    const response = await (method === "GET" ? GET : POST)(request, context);
    expect(handler).toHaveBeenCalledWith(request, context);
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("fails closed without exposing configuration errors", async () => {
    vi.mocked(getNeonAuth).mockImplementation(() => {
      throw new Error("Private runtime configuration failure");
    });
    const response = await GET(new NextRequest("http://localhost/api/auth/get-session"), {
      params: Promise.resolve({ path: ["get-session"] }),
    });
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ message: "Authentication is currently unavailable." });
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });
});
