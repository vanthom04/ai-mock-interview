import { DrizzleQueryError } from "drizzle-orm/errors"

export interface SerializedError {
  type: string
  message: string
  stack: string
  [key: string]: unknown
}

// message và stack của lỗi Drizzle chứa tham số (họ tên, nội dung CV/JD): chỉ giữ phần không có dữ liệu
const serializeQueryError = (error: DrizzleQueryError): SerializedError => {
  const cause = (error.cause ?? {}) as unknown as Record<string, unknown>
  const [, frames = ""] = (error.stack ?? "").split(error.message)

  return {
    type: "DrizzleQueryError",
    message: "Database query failed",
    stack: frames.trimStart(),
    query: error.query,
    code: cause["code"],
    table: cause["table_name"],
    column: cause["column_name"],
    constraint: cause["constraint_name"]
  }
}

/** Dùng cho mọi chỗ ghi log lỗi. */
export const serializeError = (error: unknown): SerializedError => {
  if (error instanceof DrizzleQueryError) return serializeQueryError(error)
  if (!(error instanceof Error)) return { type: typeof error, message: String(error), stack: "" }

  return {
    // Giữ các trường riêng như statusCode, code, details
    ...Object.fromEntries(Object.entries(error)),
    type: error.constructor.name,
    message: error.message,
    stack: error.stack ?? "",
    ...(error.cause !== undefined && { cause: serializeError(error.cause) })
  }
}
