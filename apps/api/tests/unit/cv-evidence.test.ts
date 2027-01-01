import { expect, it, vi } from "vitest"
import { createFakeLlm } from "@/ai/adapters/fake/fake-llm"
import { filterCvEvidence, parseCv } from "@/modules/cv/cv-parse-job"
import { buildPdf } from "../helpers/cv-files.js"

it("T7 – giữ trích dẫn có thật sau chuẩn hóa, bỏ mục bịa và trích dẫn trống", async () => {
  const { data } = await createFakeLlm().analyzeCv("[mẫu] Kỹ năng:")
  const profile = {
    ...data,
    skills: [...data.skills, { name: "Go", evidence: "  " }, { name: "Rust", evidence: "Rust" }]
  }
  const rawText = "[mẫu] Kỹ năng:\nTypeScript\n[mẫu] Dự án bán hàng\n[mẫu] Học vấn".normalize("NFD")
  expect(filterCvEvidence(profile, rawText)).toEqual({ ...data, experience: [] })
})

it("đánh dấu FAILED khi không còn mục nào có dẫn chứng", async () => {
  const repository = { markReady: vi.fn(), markFailed: vi.fn() }
  const llm = createFakeLlm()
  const { data } = await llm.analyzeCv("trích dẫn không có trong tài liệu")

  await parseCv(
    {
      repository,
      usageFor: () => () => {},
      llm: { analyzeCv: async () => ({ data, modelId: "fake", promptVersion: "fake" }) }
    },
    {
      userId: "user",
      cvId: "cv",
      buffer: buildPdf("Invoice number 0001, total amount due: 100 USD, thank you"),
      fileType: "PDF"
    }
  )

  expect(repository.markFailed).toHaveBeenCalledWith("cv", "CV_NO_CONTENT")
  expect(repository.markReady).not.toHaveBeenCalled()
})
