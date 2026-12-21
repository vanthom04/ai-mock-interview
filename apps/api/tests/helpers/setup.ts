import { vi } from "vitest"

// Stub env TRƯỚC khi module nào import config/env (TypeBox sẽ validate lúc import).
// Integration test dùng một Neon branch riêng qua TEST_DATABASE_URL.
vi.stubEnv("NODE_ENV", "test")
vi.stubEnv(
  "DATABASE_URL",
  process.env["TEST_DATABASE_URL"] ?? "postgresql://postgres:test@localhost:5432/myapp_test"
)
vi.stubEnv("NEON_AUTH_URL", "https://ep-test.neon.tech/neondb/auth")
vi.stubEnv("AWS_ACCESS_KEY_ID", "test-access-key")
vi.stubEnv("AWS_SECRET_ACCESS_KEY", "test-secret-key")
vi.stubEnv("AWS_ENDPOINT_URL_S3", "https://storage.test.neon.tech")
vi.stubEnv("AWS_REGION", "ap-southeast-1")
vi.stubEnv("STORAGE_BUCKET", "test-bucket")
// Rỗng để test không bao giờ gọi Gemini thật bằng khóa trong .env
vi.stubEnv("GEMINI_API_KEY", "")

// Không mở kết nối DB thật trong test; từng test đổi kết quả bằng vi.mocked(pingDatabase)
vi.mock("@/db/client", () => ({
  db: {},
  pingDatabase: vi.fn().mockResolvedValue(true),
  closeDatabase: vi.fn().mockResolvedValue(undefined)
}))
