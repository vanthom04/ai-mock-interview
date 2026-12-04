import { sql } from "drizzle-orm"
import { timestamp } from "drizzle-orm/pg-core"

// Mỗi lần gọi trả về một builder mới để dùng cho nhiều bảng
export const createdAtColumn = () => {
  return timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
}

export const updatedAtColumn = () => {
  return (
    timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      // Dùng giờ DB như created_at; giờ máy API lệch có thể làm updated_at < created_at
      .$onUpdate(() => sql`now()`)
  )
}
