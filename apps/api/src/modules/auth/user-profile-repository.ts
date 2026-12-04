import type { db } from "@/db/client"
import type { UpsertProfileBody } from "@mock-interview/contracts"

import { eq } from "drizzle-orm"

import { userProfiles } from "@/db/schema"

export const createUserProfileRepository = (database: typeof db) => ({
  async findByUserId(userId: string) {
    const [profile] = await database
      .select()
      .from(userProfiles)
      .where(eq(userProfiles.userId, userId))
    return profile
  },

  async upsert(userId: string, values: UpsertProfileBody) {
    const [profile] = await database
      .insert(userProfiles)
      .values({ userId, ...values })
      .onConflictDoUpdate({
        target: userProfiles.userId,
        // updated_at do $onUpdate của cột tự thêm
        set: values
      })
      .returning()

    if (profile === undefined) throw new Error("Upsert user profile returned no row")
    return profile
  }
})

export type UserProfileRepository = ReturnType<typeof createUserProfileRepository>
