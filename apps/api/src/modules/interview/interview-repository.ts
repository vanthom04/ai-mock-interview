import type { db } from "@/db/client"

import { interviewSessions } from "@/db/schema"

export const createInterviewRepository = (database: typeof db) => ({
  async create(values: typeof interviewSessions.$inferInsert) {
    const [session] = await database.insert(interviewSessions).values(values).returning()

    if (session === undefined) throw new Error("Insert interview session returned no row")
    return session
  }
})

export type InterviewRepository = ReturnType<typeof createInterviewRepository>
