import { describe, it, expect } from "vitest"
import {
  NotFoundError,
  ConflictError,
  UnauthorizedError,
  ForbiddenError,
  ValidationError,
  BadRequestError,
  isAppError,
  fromDrizzleError
} from "@/common/errors"

describe("AppError hierarchy", () => {
  it("NotFoundError có đúng statusCode và code", () => {
    const err = new NotFoundError("User", "abc-123")
    expect(err.statusCode).toBe(404)
    expect(err.code).toBe("NOT_FOUND")
    expect(err.message).toContain("abc-123")
    expect(err.isOperational).toBe(true)
  })

  it("ConflictError có đúng statusCode", () => {
    const err = new ConflictError("Email already exists")
    expect(err.statusCode).toBe(409)
    expect(err.code).toBe("CONFLICT")
  })

  it("UnauthorizedError có đúng statusCode", () => {
    const err = new UnauthorizedError()
    expect(err.statusCode).toBe(401)
  })

  it("ForbiddenError có đúng statusCode", () => {
    const err = new ForbiddenError()
    expect(err.statusCode).toBe(403)
  })

  it("ValidationError có đúng statusCode và details", () => {
    const details = [{ field: "email", message: "Invalid email" }]
    const err = new ValidationError(details)
    expect(err.statusCode).toBe(422)
    expect(err.details).toEqual(details)
  })
})

describe("isAppError()", () => {
  it("trả về true với AppError", () => {
    expect(isAppError(new NotFoundError("X"))).toBe(true)
    expect(isAppError(new ConflictError("dup"))).toBe(true)
  })

  it("trả về false với Error thông thường", () => {
    expect(isAppError(new Error("oops"))).toBe(false)
    expect(isAppError(null)).toBe(false)
    expect(isAppError("string error")).toBe(false)
  })
})

describe("fromDrizzleError()", () => {
  it("23505 unique_violation -> ConflictError", () => {
    const err = fromDrizzleError({ code: "23505", detail: "Key (email)=(x@y.com) already exists." })
    expect(err).toBeInstanceOf(ConflictError)
    expect(err.statusCode).toBe(409)
  })

  it("23503 foreign_key_violation -> BadRequestError", () => {
    const err = fromDrizzleError({ code: "23503" })
    expect(err).toBeInstanceOf(BadRequestError)
    expect(err.statusCode).toBe(400)
  })

  it("23502 not_null_violation -> BadRequestError với tên cột", () => {
    const err = fromDrizzleError({ code: "23502", column: "email" })
    expect(err).toBeInstanceOf(BadRequestError)
    expect(err.message).toContain("email")
  })

  it("lỗi không xác định -> InternalServerError", () => {
    const err = fromDrizzleError({ code: "UNKNOWN_CODE" })
    expect(err.statusCode).toBe(500)
  })

  it("không có code -> InternalServerError", () => {
    const err = fromDrizzleError(new Error("connection reset"))
    expect(err.statusCode).toBe(500)
  })
})
