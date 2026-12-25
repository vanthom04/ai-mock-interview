import { expect, it } from "vitest"
import { createFakeLlm } from "@/ai/adapters/fake/fake-llm"
import { filterCvEvidence } from "@/modules/cv/cv-parse-job"

it("T7 – giữ trích dẫn có thật sau chuẩn hóa, bỏ mục bịa và trích dẫn trống", async () => {
  const { data } = await createFakeLlm().analyzeCv("CV")
  const profile = {
    ...data,
    skills: [...data.skills, { name: "Go", evidence: "  " }, { name: "Rust", evidence: "Rust" }]
  }
  const rawText = "[mẫu] Kỹ năng:\nTypeScript\n[mẫu] Dự án bán hàng\n[mẫu] Học vấn".normalize("NFD")
  expect(filterCvEvidence(profile, rawText)).toEqual({ ...data, experience: [] })
})
