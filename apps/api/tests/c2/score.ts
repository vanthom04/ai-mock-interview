import type { CandidateProfile } from "@mock-interview/contracts"

const normalize = (text: string) => text.normalize("NFC").toLowerCase().replace(/\s+/gu, " ").trim()
const period = (value: string | null) => value?.replace(/\s*[-–—]\s*/gu, "-") ?? null
const names = (values: string[]) => values.map(normalize).sort()

// Giữ các thuộc tính cùng bản ghi để phát hiện trường hợp ghép nhầm công ty và chức danh.
const recordKey = (...fields: (string | null | string[])[]) =>
  JSON.stringify(fields.map((field) => (typeof field === "string" ? normalize(field) : field)))
function fields(profile: CandidateProfile) {
  return {
    skills: names(profile.skills.map((item) => item.name)),
    experience: profile.experience
      .map((item) => recordKey(item.title, item.organization, period(item.period)))
      .sort(),
    projects: profile.projects.map((item) => recordKey(item.name, names(item.technologies))).sort(),
    education: profile.education
      .map((item) => recordKey(item.institution, item.degree, period(item.period)))
      .sort()
  }
}

export function compareProfile(expected: CandidateProfile, actual: CandidateProfile) {
  const reference = fields(expected)
  const result = fields(actual)
  const keys = Object.keys(reference) as (keyof typeof reference)[]
  const mismatches = keys.filter(
    (key) => JSON.stringify(reference[key]) !== JSON.stringify(result[key])
  )
  return { correct: keys.length - mismatches.length, total: keys.length, mismatches }
}
