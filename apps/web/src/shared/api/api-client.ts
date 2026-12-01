import { HealthzResponseSchema, type HealthzResponse } from "@mock-interview/contracts";
import { Value } from "typebox/value";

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
