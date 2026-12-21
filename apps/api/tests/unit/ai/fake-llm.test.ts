import { Value } from "typebox/value"
import { describe, expect, it } from "vitest"
import { CandidateProfileSchema, JdSummarySchema } from "@mock-interview/contracts"

import { createFakeLlm } from "@/ai/adapters/fake/fake-llm"

describe("fake LLM", () => {
  const llm = createFakeLlm()

  it("analyzeCv trả CandidateProfile đúng schema, ghi rõ là fake", async () => {
    const result = await llm.analyzeCv("Nội dung CV")

    expect(Value.Check(CandidateProfileSchema, result.data)).toBe(true)
    expect(result).toMatchObject({ modelId: "fake", promptVersion: "fake" })
  })

  it("summarizeJd trả JdSummary đúng schema, ghi rõ là fake", async () => {
    const result = await llm.summarizeJd("Nội dung JD")

    expect(Value.Check(JdSummarySchema, result.data)).toBe(true)
    expect(result).toMatchObject({ modelId: "fake", promptVersion: "fake" })
  })

  it("mỗi lần gọi trả một bản mới, sửa bản cũ không ảnh hưởng", async () => {
    const first = await llm.analyzeCv("a")
    first.data.skills.length = 0

    const second = await llm.analyzeCv("a")

    expect(second.data.skills.length).toBeGreaterThan(0)
  })
})
