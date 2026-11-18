import { Value } from "typebox/value"

import { HealthzResponseSchema, type HealthzResponse } from "@mock-interview/contracts"

// Kiểm định phản hồi theo contract dùng chung thay vì ép kiểu
export const fetchHealthz = async (): Promise<HealthzResponse> => {
  const response = await fetch("/api/v1/healthz")
  if (!response.ok) {
    throw new Error(`Yêu cầu /healthz thất bại: ${response.status} ${response.statusText}`)
  }

  const body: unknown = await response.json()

  if (!Value.Check(HealthzResponseSchema, body)) {
    throw new Error("Phản hồi /healthz không đúng contract")
  }
  return body
}
