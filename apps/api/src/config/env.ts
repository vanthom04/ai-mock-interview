import "dotenv/config"
import { Type } from "typebox"
import { Value } from "typebox/value"

const EnvSchema = Type.Object({
  // Bắt buộc, không default: quên đặt ở production sẽ nạp pino-pretty (devDependency) và crash
  NODE_ENV: Type.Enum(["development", "test", "production"]),

  // === Server ===
  HOST: Type.String({ default: "0.0.0.0" }),
  PORT: Type.Integer({ minimum: 1, maximum: 65535, default: 3000 }),
  TRUSTED_PROXY_CIDRS: Type.String({ default: "" }),

  // === Cors (cách nhau bằng dấu phẩy) ===
  CORS_ORIGIN: Type.String({ default: "http://localhost:5173" }),

  // === Neon Postgres ===
  // Pooled connection string (host có "-pooler") — dùng cho app lúc runtime.
  // drizzle-kit dùng DATABASE_URL_UNPOOLED riêng, đọc trong drizzle.config.ts.
  DATABASE_URL: Type.String({ format: "url" }),

  // === Neon Auth (Managed Better Auth) ===
  NEON_AUTH_URL: Type.String({ format: "url" }),

  // === Neon Object Storage (S3-compatible) ===
  AWS_ACCESS_KEY_ID: Type.String({ minLength: 1 }),
  AWS_SECRET_ACCESS_KEY: Type.String({ minLength: 1 }),
  AWS_ENDPOINT_URL_S3: Type.String({ format: "url" }),
  AWS_REGION: Type.String({ minLength: 1 }),
  STORAGE_BUCKET: Type.String({ minLength: 1 }),
  STORAGE_URL_EXPIRES_SECONDS: Type.Integer({ minimum: 60, maximum: 86400, default: 3600 }),

  // === Logging ===
  LOG_LEVEL: Type.Enum(["trace", "debug", "info", "warn", "error", "fatal", "silent"], {
    default: "info"
  }),

  // === Rate limit ===
  RATE_LIMIT_MAX: Type.Integer({ default: 100 }),
  MAX_SESSIONS_PER_DAY: Type.Integer({ minimum: 1, default: 3 }),
  RATE_LIMIT_WINDOW: Type.String({ default: "1 minute" }),

  // === Swagger ===
  SWAGGER_ENABLED: Type.Boolean({ default: true }),

  // === AI ===
  // Để trống thì dùng adapter giả (không cho phép ở production)
  GEMINI_API_KEY: Type.String({ default: "" }),
  GEMINI_MODEL: Type.String({ default: "gemini-3.6-flash" }),
  GEMINI_INTERVIEW_MODEL: Type.String({ default: "gemini-3.1-flash-lite" }),
  GEMINI_INTERVIEW_FALLBACK_MODEL: Type.String({ default: "gemini-3.5-flash-lite" })
})

// Pipeline tường minh: áp default -> ép kiểu chuỗi -> bỏ biến thừa -> kiểm tra.
// (Value.Parse mặc định kiểm tra `required` trước khi áp default nên không dùng ở đây.)
const candidate = Value.Clean(
  EnvSchema,
  Value.Convert(EnvSchema, Value.Default(EnvSchema, Value.Clone({ ...process.env })))
)

if (!Value.Check(EnvSchema, candidate)) {
  console.error("Invalid environment variables:\n")
  for (const issue of Value.Errors(EnvSchema, candidate)) {
    console.error(` ${issue.instancePath === "" ? "(root)" : issue.instancePath}: ${issue.message}`)
  }
  console.error("\nFix the above and restart.\n")
  process.exit(1)
}

export const env = {
  ...candidate,
  CORS_ORIGIN: candidate.CORS_ORIGIN.split(",").map((origin) => origin.trim()),
  TRUSTED_PROXY_CIDRS: candidate.TRUSTED_PROXY_CIDRS.split(",")
    .map((proxy) => proxy.trim())
    .filter(Boolean)
}

export type Env = typeof env
