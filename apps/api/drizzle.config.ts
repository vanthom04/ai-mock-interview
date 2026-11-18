import { defineConfig } from "drizzle-kit"

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema/index.ts",
  out: "./src/db/migrations",
  dbCredentials: {
    // Chuỗi rỗng: drizzle-kit chỉ báo lỗi ở lệnh cần kết nối (push/migrate), generate vẫn chạy được
    url: process.env["DATABASE_URL_UNPOOLED"] ?? ""
  },
  schemaFilter: ["public"]
})
