import { readFileSync, readdirSync, statSync } from "node:fs"
import {
  CV_MAX_FILE_SIZE_BYTES,
  CreateJobDescriptionBodySchema,
  INTERVIEW_LEVELS,
  INTERVIEW_ROLES,
  LANGUAGES
} from "@mock-interview/contracts"
import { Value } from "typebox/value"
import { expect, it } from "vitest"
import { filterCvEvidence } from "@/modules/cv/cv-parse-job"
import { readCv, ROOT, samples } from "./dataset"
import { compareProfile } from "./score"

it("đủ cặp CV và JD theo vai trò, cấp độ, ngôn ngữ và định dạng", () => {
  expect(new Set(samples.map((s) => s.id)).size).toBe(10)
  expect(readdirSync(new URL("cv/", ROOT)).sort()).toEqual(samples.map((s) => s.cv).sort())
  expect(readdirSync(new URL("jd/", ROOT)).sort()).toEqual(samples.map((s) => s.id + ".txt").sort())
  expect(new Set(samples.map((s) => s.level))).toEqual(new Set(INTERVIEW_LEVELS))
  for (const language of LANGUAGES) {
    const group = samples.filter((s) => s.language === language)
    expect(group).toHaveLength(5)
    expect(new Set(group.map((s) => s.role))).toEqual(new Set(INTERVIEW_ROLES))
    expect(new Set(group.map((s) => s.cv.split(".").at(-1)))).toEqual(new Set(["pdf", "docx"]))
  }
})

it.each(samples)(
  "$id đọc được bằng parser thật và khớp các nhãn",
  async ({ id, cv, profile, jd, role, level, language }) => {
    expect(id.slice(3)).toBe([role, level, language].join("-").toLowerCase())
    expect(cv.split(".")[0]).toBe(id)
    expect(statSync(new URL("cv/" + cv, ROOT)).size).toBeLessThanOrEqual(CV_MAX_FILE_SIZE_BYTES)
    const text = await readCv(cv)
    expect(text.length).toBeGreaterThanOrEqual(50)
    expect(filterCvEvidence(profile, text)).toEqual(profile)
    const source = text.normalize("NFC").replace(/\s+/gu, " ")
    for (const entry of [
      ...profile.skills,
      ...profile.projects,
      ...profile.education,
      ...profile.experience
    ]) {
      for (const value of Object.values(entry)
        .flat()
        .filter((item) => typeof item === "string"))
        expect(source).toContain(value)
    }
    const rawText = readFileSync(new URL("jd/" + id + ".txt", ROOT), "utf8")
    expect(Value.Check(CreateJobDescriptionBodySchema, { title: jd.title, rawText })).toBe(true)
    for (const label of Object.values(jd)
      .flat()
      .filter((item) => item !== null))
      expect(rawText).toContain(label)
  }
)

it("bỏ qua thứ tự, hoa thường, cách viết khoảng năm và diễn đạt tóm tắt", () => {
  const profile = samples.find((s) => s.profile.experience.length === 2)?.profile
  if (!profile) throw new Error("Thiếu mẫu có hai công việc")
  const actual = structuredClone(profile)
  actual.skills.reverse()
  actual.experience.reverse()
  for (const item of actual.experience) {
    item.summary = "Diễn đạt khác"
    item.title = item.title.toUpperCase()
    item.period = item.period?.replace(" - ", "–") ?? null
  }
  expect(compareProfile(profile, actual)).toEqual({ correct: 4, total: 4, mismatches: [] })
  const [a, b] = actual.experience
  if (!a || !b) throw new Error("Thiếu kinh nghiệm")
  const org = a.organization
  a.organization = b.organization
  b.organization = org
  expect(compareProfile(profile, actual).mismatches).toEqual(["experience"])
})

it("phạt kỹ năng thừa, dự án thiếu và bằng cấp tự suy ra", () => {
  const profile = samples.find((s) => s.profile.education.some((e) => e.degree === null))?.profile
  if (!profile) throw new Error("Thiếu mẫu khuyết bằng cấp")
  const actual = {
    ...profile,
    skills: [...profile.skills, { name: "Rust", evidence: "Rust" }],
    projects: [],
    education: profile.education.map((e) => ({ ...e, degree: "MBA" }))
  }
  expect(compareProfile(profile, actual)).toEqual({
    correct: 1,
    total: 4,
    mismatches: ["skills", "projects", "education"]
  })
})
