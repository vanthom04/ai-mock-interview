import postgres from "postgres"
import { drizzle } from "drizzle-orm/postgres-js"

import { env } from "@/config/env"
import * as schema from "./schema"

const client = postgres(env.DATABASE_URL, {
  max: env.NODE_ENV === "production" ? 20 : 5,
  idle_timeout: 30, // giây — đóng connection rảnh phía client
  connect_timeout: 10 // giây
})

// Không bật logger của Drizzle: nó in cả tham số, tức nội dung CV/JD và hồ sơ người dùng
export const db = drizzle({ client, schema })

export const pingDatabase = async (): Promise<boolean> => {
  try {
    await client`SELECT 1`
    return true
  } catch {
    return false
  }
}

export const closeDatabase = async (): Promise<void> => {
  // Chờ query đang chạy tối đa 5 giây rồi đóng hẳn
  await client.end({ timeout: 5 })
  console.info("[db] Connection pool closed")
}
