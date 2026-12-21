import { ErrorEnvelopeSchema, HealthzResponseSchema, type HealthzResponse } from "@mock-interview/contracts";
import { Value } from "typebox/value";

export interface TokenProvider {
  getToken(options: { forceRefresh: boolean }): Promise<string | null>;
  /** Changes on login/logout, even when the next login is the same account. */
  getSessionVersion(): number;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export type ApiFetch = (path: string, init?: RequestInit) => Promise<Response>;

export function createApiFetch(provider: TokenProvider, onUnauthorized: () => void = () => {}): ApiFetch {
  return async (path, init = {}) => {
    // This transport only sends credentials to our same-origin business API.
    const url = new URL(path, "https://application.invalid");
    if (
      !path.startsWith("/api/v1/") ||
      url.origin !== "https://application.invalid" ||
      !url.pathname.startsWith("/api/v1/") ||
      path.includes("\\")
    ) {
      throw new Error("Expected a same-origin /api/v1/ path");
    }
    if (typeof ReadableStream !== "undefined" && init.body instanceof ReadableStream)
      throw new Error("Streaming request bodies cannot be retried");
    const sessionVersion = provider.getSessionVersion();
    const sessionChanged = () => provider.getSessionVersion() !== sessionVersion;
    const assertSession = () => {
      if (sessionChanged()) throw new DOMException("Authentication session changed", "AbortError");
    };
    for (let attempt = 0; attempt < 2; attempt++) {
      assertSession();
      init.signal?.throwIfAborted();
      const token = await provider.getToken({ forceRefresh: attempt === 1 });
      assertSession();
      init.signal?.throwIfAborted();
      if (!token) {
        onUnauthorized();
        throw new ApiError(401, "Please sign in again.", "UNAUTHORIZED");
      }
      const headers = new Headers(init.headers);
      headers.set("Authorization", `Bearer ${token}`);
      const response = await fetch(path, {
        ...init,
        headers,
        credentials: "omit",
        cache: "no-store",
        redirect: "error",
      });
      if (sessionChanged()) {
        await response.body?.cancel().catch(() => {});
        assertSession();
      }
      if (response.status === 401 && attempt === 0) {
        await response.body?.cancel();
        continue;
      }
      if (response.status === 401) onUnauthorized();
      if (!response.ok) {
        const body: unknown = await response.json().catch(() => null);
        throw new ApiError(
          response.status,
          Value.Check(ErrorEnvelopeSchema, body) ? body.error.message : `Request failed (${response.status})`,
          Value.Check(ErrorEnvelopeSchema, body) ? body.error.code : undefined,
        );
      }
      return response;
    }
    throw new ApiError(401, "Please sign in again.", "UNAUTHORIZED");
  };
}

let authenticatedFetch: ApiFetch | undefined;

// Called by the auth composition root; shared HTTP code has no SDK/store dependency.
export function configureApiAuth(provider: TokenProvider, onUnauthorized: () => void) {
  authenticatedFetch = createApiFetch(provider, onUnauthorized);
}

export const apiFetch: ApiFetch = (path, init) => {
  if (!authenticatedFetch) return Promise.reject(new Error("API authentication has not been configured"));
  return authenticatedFetch(path, init);
};

export async function fetchHealthz(signal?: AbortSignal): Promise<HealthzResponse> {
  const response = await fetch("/api/v1/healthz", { signal });
  if (!response.ok) {
    throw new Error(`Yêu cầu /healthz thất bại: ${response.status} ${response.statusText}`);
  }

  const body: unknown = await response.json();
  if (!Value.Check(HealthzResponseSchema, body)) {
    throw new Error("Phản hồi /healthz không đúng contract");
  }

  return body;
}
