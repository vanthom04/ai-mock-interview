/** Read Only: bảng do Neon Auth quản lý, chỉ khai báo để tạo khóa ngoại. Không export trong schema/index.ts. */
import { boolean, pgSchema, text, timestamp, uuid } from "drizzle-orm/pg-core"

const neonAuth = pgSchema("neon_auth")

export const neonAuthUser = neonAuth.table("user", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  email: text("email").notNull().unique("user_email_key"),
  emailVerified: boolean("emailVerified").notNull(),
  image: text("image"),
  createdAt: timestamp("createdAt", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).notNull().defaultNow(),
  role: text("role"),
  banned: boolean("banned"),
  banReason: text("banReason"),
  banExpires: timestamp("banExpires", { withTimezone: true })
})
