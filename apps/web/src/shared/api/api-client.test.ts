import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchHealthz } from "./api-client";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fetchHealthz", () => {
  it("returns the response when it matches the shared contract", async () => {
    const body = {
      data: { status: "ok", database: "up" },
      error: null,
      meta: { correlationId: "req-1" },
    };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(body)));

    await expect(fetchHealthz()).resolves.toEqual(body);
    expect(fetch).toHaveBeenCalledWith("/api/v1/healthz", { signal: undefined });
  });

  it("reports unsuccessful HTTP responses", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 500, statusText: "Server Error" })));

    await expect(fetchHealthz()).rejects.toThrow("500 Server Error");
  });

  it("rejects a body that does not match the shared contract", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ status: "ok" })));

    await expect(fetchHealthz()).rejects.toThrow("contract");
  });
});
