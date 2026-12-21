import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, createApiFetch as createScopedApiFetch, fetchHealthz, type TokenProvider } from "./api-client";

// Static fixtures have no session transitions unless the test supplies a version.
function createApiFetch(
  provider: Pick<TokenProvider, "getToken"> & Partial<Pick<TokenProvider, "getSessionVersion">>,
  onUnauthorized?: () => void,
) {
  return createScopedApiFetch({ getSessionVersion: () => 0, ...provider }, onUnauthorized);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("authenticated apiFetch", () => {
  it("does not expire the new session when the retry itself returns a late 401", async () => {
    let version = 1;
    const retry = Promise.withResolvers<Response>();
    const retryStarted = Promise.withResolvers<void>();
    const getToken = vi.fn().mockResolvedValue("fixture-token");
    const onUnauthorized = vi.fn();
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(new Response(null, { status: 401 }))
        .mockImplementationOnce(() => {
          retryStarted.resolve();
          return retry.promise;
        }),
    );
    const request = createApiFetch({ getToken, getSessionVersion: () => version }, onUnauthorized)("/api/v1/users/me");
    const rejected = expect(request).rejects.toMatchObject({ name: "AbortError" });
    await retryStarted.promise;
    version++;
    retry.resolve(new Response(null, { status: 401 }));
    await rejected;
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it.each([200, 401])(
    "discards a late HTTP %i after switching accounts without retrying or expiring the new session",
    async (status) => {
      let version = 1;
      let complete!: (response: Response) => void;
      const started = Promise.withResolvers<void>();
      const getToken = vi.fn().mockResolvedValue("fixture-old-account");
      const onUnauthorized = vi.fn();
      vi.stubGlobal(
        "fetch",
        vi.fn(() => {
          started.resolve();
          return new Promise<Response>((resolve) => {
            complete = resolve;
          });
        }),
      );
      const request = createApiFetch({ getToken, getSessionVersion: () => version }, onUnauthorized)(
        "/api/v1/users/me",
        { method: "PUT", body: "{}" },
      );
      const rejected = expect(request).rejects.toMatchObject({ name: "AbortError" });
      await started.promise;
      version++;
      complete(new Response(null, { status }));
      await rejected;
      expect(fetch).toHaveBeenCalledOnce();
      expect(getToken).toHaveBeenCalledOnce();
      expect(onUnauthorized).not.toHaveBeenCalled();
    },
  );

  it.each([false, true])("does not send a token resolved after the session changed (refresh=%s)", async (refresh) => {
    let version = 1;
    const lookup = Promise.withResolvers<string | null>();
    const started = Promise.withResolvers<void>();
    const getToken = vi.fn(async ({ forceRefresh }: { forceRefresh: boolean }) => {
      if (forceRefresh !== refresh) return "fixture-old-account";
      started.resolve();
      return lookup.promise;
    });
    const onUnauthorized = vi.fn();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 401 })));
    const request = createApiFetch({ getToken, getSessionVersion: () => version }, onUnauthorized)("/api/v1/users/me");
    const rejected = expect(request).rejects.toMatchObject({ name: "AbortError" });
    await started.promise;
    version++;
    lookup.resolve(null);
    await rejected;
    expect(fetch).toHaveBeenCalledTimes(refresh ? 1 : 0);
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it("attaches the current JWT and preserves headers, method, body and signal", async () => {
    const getToken = vi.fn().mockResolvedValue("current-jwt");
    const signal = new AbortController().signal;
    const headers = new Headers({ "Content-Type": "application/json", Authorization: "Bearer stale" });
    const response = new Response(null, { status: 204 });
    const request = vi.fn().mockResolvedValue(response);
    vi.stubGlobal("fetch", request);

    await expect(
      createApiFetch({ getToken })("/api/v1/users/me", {
        method: "PUT",
        headers,
        body: "{}",
        signal,
      }),
    ).resolves.toBe(response);
    const options = request.mock.calls[0][1] as RequestInit;
    expect(new Headers(options.headers).get("Authorization")).toBe("Bearer current-jwt");
    expect(new Headers(options.headers).get("Content-Type")).toBe("application/json");
    expect(options).toMatchObject({ method: "PUT", body: "{}", signal, cache: "no-store", redirect: "error" });
    expect(headers.get("Authorization")).toBe("Bearer stale");
    expect(getToken).toHaveBeenCalledWith({ forceRefresh: false });
  });

  it("refreshes once after 401 and replays with the fresh JWT", async () => {
    const getToken = vi.fn().mockResolvedValueOnce("old").mockResolvedValueOnce("fresh");
    const onUnauthorized = vi.fn();
    const request = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(Response.json({ data: "ok" }));
    vi.stubGlobal("fetch", request);
    await createApiFetch({ getToken }, onUnauthorized)("/api/v1/users/me", { method: "PUT", body: "{}" });
    expect(getToken.mock.calls).toEqual([[{ forceRefresh: false }], [{ forceRefresh: true }]]);
    expect(request).toHaveBeenCalledTimes(2);
    expect(new Headers(request.mock.calls[1][1].headers).get("Authorization")).toBe("Bearer fresh");
    expect(request.mock.calls[1][1].body).toBe("{}");
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it("stops after the second 401 and invalidates the local session", async () => {
    const request = vi.fn().mockImplementation(() => Promise.resolve(new Response(null, { status: 401 })));
    const onUnauthorized = vi.fn();
    vi.stubGlobal("fetch", request);
    await expect(
      createApiFetch({ getToken: vi.fn().mockResolvedValue("jwt") }, onUnauthorized)("/api/v1/users/me"),
    ).rejects.toMatchObject({ status: 401 });
    expect(request).toHaveBeenCalledTimes(2);
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  it.each([403, 404, 422, 429, 500])("does not refresh or retry HTTP %i", async (status) => {
    const getToken = vi.fn().mockResolvedValue("jwt");
    const onUnauthorized = vi.fn();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status })));
    await expect(createApiFetch({ getToken }, onUnauthorized)("/api/v1/users/me")).rejects.toMatchObject({ status });
    expect(fetch).toHaveBeenCalledOnce();
    expect(getToken).toHaveBeenCalledOnce();
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it("preserves the shared error envelope's code and message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        Response.json(
          {
            data: null,
            error: { code: "FORBIDDEN", message: "Denied" },
            meta: { correlationId: "req-1" },
          },
          { status: 403 },
        ),
      ),
    );
    await expect(createApiFetch({ getToken: async () => "jwt" })("/api/v1/users/me")).rejects.toMatchObject({
      status: 403,
      code: "FORBIDDEN",
      message: "Denied",
    });
  });

  it("does not send a request without a session", async () => {
    vi.stubGlobal("fetch", vi.fn());
    const onUnauthorized = vi.fn();
    await expect(
      createApiFetch({ getToken: async () => null }, onUnauthorized)("/api/v1/users/me"),
    ).rejects.toBeInstanceOf(ApiError);
    expect(fetch).not.toHaveBeenCalled();
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  it("does not retry when the session disappears during refresh", async () => {
    const getToken = vi.fn().mockResolvedValueOnce("old").mockResolvedValueOnce(null);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 401 })));
    await expect(createApiFetch({ getToken })("/api/v1/users/me")).rejects.toMatchObject({ status: 401 });
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("propagates network and refresh failures without extra requests", async () => {
    const offline = new TypeError("Offline");
    const getToken = vi.fn().mockResolvedValue("jwt");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(offline));
    await expect(createApiFetch({ getToken })("/api/v1/users/me")).rejects.toBe(offline);
    expect(fetch).toHaveBeenCalledOnce();
    getToken.mockReset().mockResolvedValueOnce("jwt").mockRejectedValueOnce(offline);
    vi.mocked(fetch)
      .mockReset()
      .mockResolvedValueOnce(new Response(null, { status: 401 }));
    await expect(createApiFetch({ getToken })("/api/v1/users/me")).rejects.toBe(offline);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("honors cancellation while awaiting the token", async () => {
    const controller = new AbortController();
    vi.stubGlobal("fetch", vi.fn());
    const getToken = vi.fn(async () => {
      controller.abort();
      return "jwt";
    });
    await expect(createApiFetch({ getToken })("/api/v1/users/me", { signal: controller.signal })).rejects.toMatchObject(
      { name: "AbortError" },
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    "https://other.example/api/v1/users/me",
    "//other.example/api/v1/",
    "/api/v1/../../auth",
    "/api/v1/..\\auth",
  ])("rejects a path outside the business API: %s", async (path) => {
    const getToken = vi.fn();
    await expect(createApiFetch({ getToken })(path)).rejects.toThrow("same-origin");
    expect(getToken).not.toHaveBeenCalled();
  });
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
