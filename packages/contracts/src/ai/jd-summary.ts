import { Type, type Static } from "typebox"

export const JD_SUMMARY_SCHEMA_VERSION = 1

const Text = Type.String({ minLength: 1 })

// Tóm tắt JD, lưu ở job_descriptions.summary
export const JdSummarySchema = Type.Object({
  title: Type.Union([Text, Type.Null()]),
  responsibilities: Type.Array(Text),
  requiredSkills: Type.Array(Text),
  niceToHave: Type.Array(Text),
  seniorityHints: Type.Array(Text)
})
export type JdSummary = Static<typeof JdSummarySchema>
