import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

// Vô hiệu hoá dotenv để kết quả không phụ thuộc vào file .env trên máy dev
vi.mock("dotenv/config", () => ({}))

const loadEnv = async () => {
  vi.resetModules()
  return (await import("@/config/env")).env
}

describe("config/env", () => {
  let snapshot: NodeJS.ProcessEnv

  beforeEach(() => {
    snapshot = { ...process.env }
  })

  afterEach(() => {
    for (const key of Object.keys(process.env)) {
      if (!(key in snapshot)) delete process.env[key]
    }
    for (const [key, value] of Object.entries(snapshot)) {
      if (value !== undefined) process.env[key] = value
    }
    vi.resetAllMocks()
  })

  it("ép kiểu chuỗi sang số / boolean và tách CORS_ORIGIN thành mảng", async () => {
    vi.stubEnv("MAX_SESSIONS_PER_DAY", "10")
    vi.stubEnv("PORT", "8080")
    vi.stubEnv("SWAGGER_ENABLED", "false")
    vi.stubEnv("STORAGE_URL_EXPIRES_SECONDS", "120")
    vi.stubEnv("CORS_ORIGIN", "http://a.com, http://b.com")

    const env = await loadEnv()

    expect(env.MAX_SESSIONS_PER_DAY).toBe(10)
    expect(env.PORT).toBe(8080)
    expect(env.SWAGGER_ENABLED).toBe(false)
    expect(env.STORAGE_URL_EXPIRES_SECONDS).toBe(120)
    expect(env.CORS_ORIGIN).toEqual(["http://a.com", "http://b.com"])
  })

  it("áp giá trị mặc định khi biến không được đặt", async () => {
    for (const key of [
      "PORT",
      "HOST",
      "SWAGGER_ENABLED",
      "LOG_LEVEL",
      "CORS_ORIGIN",
      "MAX_SESSIONS_PER_DAY",
      "RATE_LIMIT_MAX"
    ]) {
      vi.stubEnv(key, undefined)
    }

    const env = await loadEnv()

    expect(env).toMatchObject({
      MAX_SESSIONS_PER_DAY: 3,
      PORT: 3000,
      HOST: "0.0.0.0",
      SWAGGER_ENABLED: true,
      LOG_LEVEL: "info",
      RATE_LIMIT_MAX: 100,
      CORS_ORIGIN: ["http://localhost:5173"]
    })
  })

  it("chỉ giữ các biến đã khai báo, không rò biến môi trường khác", async () => {
    vi.stubEnv("SOME_UNRELATED_SECRET", "should-not-leak")

    const env = await loadEnv()

    expect(env).not.toHaveProperty("SOME_UNRELATED_SECRET")
    expect(env).not.toHaveProperty("PATH")
  })

  it("in lỗi và thoát process khi cấu hình không hợp lệ", async () => {
    vi.stubEnv("DATABASE_URL", "not a url")
    vi.stubEnv("PORT", "99999")
    vi.stubEnv("AWS_ACCESS_KEY_ID", "")
    const errors: string[] = []
    vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
      errors.push(args.join(" "))
    })
    vi.spyOn(process, "exit").mockImplementation(() => {
      throw new Error("process.exit called")
    })

    await expect(loadEnv()).rejects.toThrow("process.exit called")

    const output = errors.join("\n")
    expect(output).toContain("DATABASE_URL")
    expect(output).toContain("PORT")
    expect(output).toContain("AWS_ACCESS_KEY_ID")
  })
})
