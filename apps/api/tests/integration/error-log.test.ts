import type { FastifyInstance } from "fastify"
import { DrizzleQueryError } from "drizzle-orm/errors"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

import { buildApp } from "@/app"
import { serializeError } from "@/common/serialize-error"
import { bearer } from "../helpers/app.js"
import { signTestToken, testKeyResolver } from "../helpers/jwt.js"

const { upsert } = vi.hoisted(() => ({ upsert: vi.fn() }))

vi.mock("@/modules/auth/user-profile-repository", () => ({
  createUserProfileRepository: () => ({ upsert })
}))

const SECRET = "NOI-DUNG-BI-MAT"
const query = "insert into user_profiles (full_name) values ($1)"

// Postgres cũng có thể nhắc lại giá trị trong message và detail của nó
const databaseError = () =>
  new DrizzleQueryError(
    query,
    [`${SECRET}\n    at ${SECRET}`],
    Object.assign(new Error(`invalid input: "${SECRET}"`), {
      code: "23514",
      constraint_name: "user_profiles_full_name_len_chk",
      detail: `Failing row contains (${SECRET}).`
    })
  )

describe("log lỗi database", () => {
  let app: FastifyInstance
  let output = ""

  beforeAll(async () => {
    app = await buildApp({
      authKeyResolver: testKeyResolver,
      logStream: {
        write: (line) => {
          output += line
        }
      }
    })
  })
  afterAll(async () => {
    await app.close()
  })

  it("không ghi giá trị đang lưu nhưng đủ thông tin để tìm lỗi", async () => {
    upsert.mockRejectedValue(databaseError())

    const res = await app.inject({
      method: "PUT",
      url: "/api/v1/users/me/profile",
      headers: bearer(await signTestToken()),
      payload: { fullName: SECRET, targetRole: "BACKEND", experienceYears: 1 }
    })

    expect(res.statusCode).toBe(500)
    expect(output).toContain("Unhandled Error")
    expect(output).not.toContain(SECRET)
    expect(output).toContain(query)
    expect(output).toContain("23514")
    expect(output).toContain("user_profiles_full_name_len_chk")
  })

  it("che cả lỗi database nằm trong cause của lỗi khác", () => {
    const wrapped = new Error("Save failed", { cause: databaseError() })

    expect(JSON.stringify(serializeError(wrapped))).not.toContain(SECRET)
  })

  it("giữ nguyên thông tin của lỗi thường", () => {
    const error = Object.assign(new Error("S3 down"), { statusCode: 502 })

    expect(serializeError(error)).toMatchObject({
      type: "Error",
      message: "S3 down",
      statusCode: 502,
      stack: expect.stringContaining("S3 down")
    })
    expect(serializeError("hỏng")).toMatchObject({ message: "hỏng" })
  })
})
