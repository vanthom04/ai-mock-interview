import { Type, type Static } from "typebox"

export const CANDIDATE_PROFILE_SCHEMA_VERSION = 1

const Text = Type.String({ minLength: 1 })
// Trường không có trong CV thì để null, không bịa
const OptionalText = Type.Union([Text, Type.Null()])

// Kết quả phân tích CV, lưu ở cv_documents.profile. `evidence` là đoạn trích trong CV
export const CandidateProfileSchema = Type.Object({
  skills: Type.Array(Type.Object({ name: Text, evidence: Text })),
  experience: Type.Array(
    Type.Object({
      title: Text,
      organization: OptionalText,
      period: OptionalText,
      summary: Text,
      evidence: Text
    })
  ),
  projects: Type.Array(
    Type.Object({ name: Text, summary: Text, technologies: Type.Array(Text), evidence: Text })
  ),
  education: Type.Array(
    Type.Object({
      institution: Text,
      degree: OptionalText,
      period: OptionalText,
      evidence: Text
    })
  ),
  // Điểm còn thiếu nên không có đoạn trích
  gaps: Type.Array(Text)
})
export type CandidateProfile = Static<typeof CandidateProfileSchema>
