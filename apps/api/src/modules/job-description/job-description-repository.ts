import type { db } from "@/db/client"

import { and, eq } from "drizzle-orm"

import { jobDescriptions } from "@/db/schema"

export const createJobDescriptionRepository = (database: typeof db) => ({
  // Luôn lọc theo chủ sở hữu: JD của người khác coi như không tồn tại
  async findOwned(jdId: string, userId: string) {
    const [jobDescription] = await database
      .select({
        id: jobDescriptions.id,
        summary: jobDescriptions.summary
      })
      .from(jobDescriptions)
      .where(and(eq(jobDescriptions.id, jdId), eq(jobDescriptions.userId, userId)))

    return jobDescription
  },

  async create(values: typeof jobDescriptions.$inferInsert) {
    const [jobDescription] = await database.insert(jobDescriptions).values(values).returning()

    if (jobDescription === undefined) {
      throw new Error("Insert job description returned no row")
    }

    return jobDescription
  }
})

export type JobDescriptionRepository = ReturnType<typeof createJobDescriptionRepository>
