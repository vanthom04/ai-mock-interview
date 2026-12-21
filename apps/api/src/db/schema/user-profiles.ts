import { sql } from "drizzle-orm"
import { pgTable, uuid, text, smallint, check } from "drizzle-orm/pg-core"

import { neonAuthUser } from "./neon-auth"
import { interviewRoleEnum } from "./enums"
import { createdAtColumn, updatedAtColumn } from "./timestamp-columns"

export const userProfiles = pgTable(
  "user_profiles",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => neonAuthUser.id, { onDelete: "cascade" }),
    fullName: text("full_name").notNull(),
    targetRole: interviewRoleEnum("target_role").notNull(),
    experienceYears: smallint("experience_years").notNull(),
    createdAt: createdAtColumn(),
    updatedAt: updatedAtColumn()
  },
  (table) => [
    check("user_profiles_full_name_len_chk", sql`char_length(${table.fullName}) BETWEEN 1 AND 100`),
    check("user_profiles_full_name_not_blank_chk", sql`${table.fullName} ~ '[^[:space:]]'`),
    check("user_profiles_experience_years_chk", sql`${table.experienceYears} BETWEEN 0 AND 50`)
  ]
)
