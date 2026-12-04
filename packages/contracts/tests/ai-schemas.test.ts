import { Value } from "typebox/value"
import { describe, expect, it } from "vitest"

import { CandidateProfileSchema, JdSummarySchema } from "../src"

const profile = {
  skills: [{ name: "TypeScript", evidence: "3 năm dùng TypeScript" }],
  experience: [
    { title: "Backend Developer", organization: null, period: null, summary: "API", evidence: "x" }
  ],
  projects: [{ name: "Shop", summary: "REST API", technologies: [], evidence: "x" }],
  education: [{ institution: "UIT", degree: null, period: null, evidence: "x" }],
  gaps: []
}

describe("CandidateProfileSchema", () => {
  it("nhận hồ sơ hợp lệ, trường không có trong CV để null", () => {
    expect(Value.Check(CandidateProfileSchema, profile)).toBe(true)
  })

  it.each([
    ["kỹ năng thiếu evidence", { ...profile, skills: [{ name: "Go" }] }],
    ["evidence rỗng", { ...profile, skills: [{ name: "Go", evidence: "" }] }],
    ["thiếu mục gaps", { ...profile, gaps: undefined }]
  ])("từ chối khi %s", (_name, value) => {
    expect(Value.Check(CandidateProfileSchema, value)).toBe(false)
  })
})

describe("JdSummarySchema", () => {
  const summary = {
    title: null,
    responsibilities: ["Viết API"],
    requiredSkills: ["Node.js"],
    niceToHave: [],
    seniorityHints: []
  }

  it("nhận tóm tắt hợp lệ", () => {
    expect(Value.Check(JdSummarySchema, summary)).toBe(true)
  })

  it("từ chối khi requiredSkills không phải mảng", () => {
    expect(Value.Check(JdSummarySchema, { ...summary, requiredSkills: "Node.js" })).toBe(false)
  })
})
