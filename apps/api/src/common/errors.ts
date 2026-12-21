import type { ErrorCode } from "@mock-interview/contracts"

//============================================
// Base error
//============================================

export class AppError extends Error {
  public readonly isOperational = true

  constructor(
    public readonly statusCode: number,
    public readonly code: ErrorCode,
    message: string,
    public readonly details?: unknown
  ) {
    super(message)
    this.name = this.constructor.name
    Error.captureStackTrace(this, this.constructor)
  }
}

//============================================
// 4xx Client errors
//============================================

/** 400 — Payload không hợp lệ, thiếu field, sai format */
export class BadRequestError extends AppError {
  constructor(message = "Bad request", details?: unknown) {
    super(400, "BAD_REQUEST", message, details)
  }
}

/** 401 — Chưa xác thực hoặc token hết hạn */
export class UnauthorizedError extends AppError {
  constructor(message = "Authentication required") {
    super(401, "UNAUTHORIZED", message)
  }
}

/** 403 — Đã xác thực nhưng không có quyền */
export class ForbiddenError extends AppError {
  constructor(message = "Insufficient permissions") {
    super(403, "FORBIDDEN", message)
  }
}

/** 404 — Resource không tồn tại */
export class NotFoundError extends AppError {
  constructor(resource: string, identifier?: string | number) {
    const message =
      identifier !== undefined ? `${resource} '${identifier}' not found` : `${resource} not found`
    super(404, "NOT_FOUND", message)
  }
}

/** 405 — HTTP method không được hỗ trợ trên route này */
export class MethodNotAllowedError extends AppError {
  constructor(method: string, path: string) {
    super(405, "METHOD_NOT_ALLOWED", `${method} ${path} is not allowed`)
  }
}

/** 409 — Conflict: email đã tồn tại, duplicate key, v.v. */
export class ConflictError extends AppError {
  constructor(message: string, details?: unknown) {
    super(409, "CONFLICT", message, details)
  }
}

/** 409 — Chưa tạo hồ sơ nên chưa dùng được chức năng */
export class ProfileRequiredError extends AppError {
  constructor(message = "Create your profile first") {
    super(409, "PROFILE_REQUIRED", message)
  }
}

/** 409 — Phiên không ở trạng thái cho phép thao tác này */
export class SessionInvalidStateError extends AppError {
  constructor(message = "Interview session is not in a valid state for this action") {
    super(409, "SESSION_INVALID_STATE", message)
  }
}

/** 410 — Resource đã bị xoá vĩnh viễn, không thể khôi phục */
export class GoneError extends AppError {
  constructor(resource: string) {
    super(410, "GONE", `${resource} has been permanently deleted`)
  }
}

/** 422 — CV phân tích lỗi nên không dùng để phỏng vấn được */
export class CvParseFailedError extends AppError {
  constructor(message = "CV could not be parsed") {
    super(422, "CV_PARSE_FAILED", message)
  }
}

/** 422 — Không phải PDF/DOCX hợp lệ */
export class CvInvalidTypeError extends AppError {
  constructor(message = "Only PDF or DOCX files are accepted") {
    super(422, "CV_INVALID_TYPE", message)
  }
}

/** 422 — Validation thất bại (TypeBox / JSON Schema) */
export class ValidationError extends AppError {
  constructor(details: unknown, message = "Validation failed") {
    super(422, "VALIDATION_ERROR", message, details)
  }
}

/** 429 — Rate limit vượt quá */
export class TooManyRequestsError extends AppError {
  constructor(message = "Too many requests, please try again later") {
    super(429, "TOO_MANY_REQUESTS", message)
  }
}

//============================================
// 5xx Server errors
//============================================

/** 500 — Lỗi không mong muốn, bug, exception chưa handle */
export class InternalServerError extends AppError {
  constructor(message = "Internal server error") {
    super(500, "INTERNAL_ERROR", message)
  }
}

/** 502 — Upstream service trả về lỗi */
export class BadGatewayError extends AppError {
  constructor(service: string) {
    super(502, "BAD_GATEWAY", `Upstream service '${service}' returned an error`)
  }
}

/** 503 — Service tạm thời không khả dụng (đang bảo trì, quá tải) */
export class ServiceUnavailableError extends AppError {
  constructor(message = "Service temporarily unavailable") {
    super(503, "SERVICE_UNAVAILABLE", message)
  }
}

/** 504 — Upstream service timeout */
export class GatewayTimeoutError extends AppError {
  constructor(service: string) {
    super(504, "GATEWAY_TIMEOUT", `Upstream service '${service}' timed out`)
  }
}

/** 504 — Nhà cung cấp AI không trả lời kịp */
export class AiProviderTimeoutError extends AppError {
  constructor(message = "AI provider timed out") {
    super(504, "AI_PROVIDER_TIMEOUT", message)
  }
}

//============================================
// Type guards & helpers
//============================================

/** Type guard — kiểm tra error có phải AppError không. */
export const isAppError = (error: unknown): error is AppError => {
  return error instanceof AppError
}

/**
 * Map pg / Drizzle error codes thành AppError tương ứng.
 *
 * PostgreSQL error codes:
 * https://www.postgresql.org/docs/current/errcodes-appendix.html
 *
 * @example
 * try {
 *   await db.insert(users).values(data)
 * } catch (err) {
 *   throw fromDrizzleError(err)
 * }
 */
export const fromDrizzleError = (error: unknown): AppError => {
  const e = error as Record<string, unknown>
  const code = e["code"] as string | undefined

  // 23505 — unique_violation (duplicate key value)
  if (code === "23505") {
    const detail = (e["detail"] as string | undefined) ?? "Duplicate value"
    return new ConflictError(detail)
  }

  // 23503 — foreign_key_violation
  if (code === "23503") {
    return new BadRequestError("Referenced record does not exist")
  }

  // 23502 — not_null_violation
  if (code === "23502") {
    const column = (e["column"] as string | undefined) ?? "field"
    return new BadRequestError(`Field '${column}' cannot be null`)
  }

  // 23514 — check_violation (CHECK constraint failed)
  if (code === "23514") {
    const constraint = (e["constraint"] as string | undefined) ?? "constraint"
    return new BadRequestError(`Check constraint failed: ${constraint}`)
  }

  // 22001 — string_data_right_truncation (value too long)
  if (code === "22001") {
    return new BadRequestError("Value too long for field")
  }

  // 22003 — numeric_value_out_of_range
  if (code === "22003") {
    return new BadRequestError("Numeric value out of range")
  }

  // 42P01 — undefined_table (table doesn't exist — migration chưa chạy)
  if (code === "42P01") {
    const table = (e["table"] as string | undefined) ?? "unknown"
    return new InternalServerError(`Table '${table}' does not exist. Run migrations first.`)
  }

  // 08006 / 08001 — connection_failure
  if (code === "08006" || code === "08001") {
    return new ServiceUnavailableError("Database connection failed")
  }

  return new InternalServerError("Database error")
}
