import { expect, it } from "vitest"
import { latencyStats, measure, summarize } from "./metrics"
import { SAMPLES } from "./samples"

it("đủ bộ mẫu C1 và mỗi câu STT có thuật ngữ", () => {
  for (const { answers, questions } of Object.values(SAMPLES)) {
    expect(new Set(answers).size).toBe(10)
    expect(new Set(questions).size).toBe(5)
    for (const text of answers) {
      expect(measure(text, "").missing).toHaveLength(1)
      expect(
        measure(text, text.replaceAll(/[[\]]/g, "").toUpperCase().normalize("NFD"))
      ).toMatchObject({ errors: 0, missing: [] })
    }
  }
})

it("tính lỗi thêm, xóa, thay và khớp cả cụm từ", () => {
  expect(measure("Tôi dùng [Git]", "Tôi đã dùng GitHub")).toEqual({
    errors: 2,
    count: 3,
    missing: ["Git"]
  })
  expect(measure("write a [unit test]", "write a test").errors).toBe(1)
  expect(measure("write a [unit test]", "write a unit fast test").missing).toEqual(["unit test"])
})

it("tính WER theo tổng số từ, phân biệt mẫu trống với chưa đo", () => {
  expect(summarize(["a"], {}).wer).toBeNull()
  expect(summarize(["a", "b c d e", "f"], { a: "", "b c d e": "b c d e" })).toEqual({
    samples: 2,
    wer: 0.2,
    missing: []
  })
})

it("tính phân vị theo thứ hạng gần trên", () => {
  expect(latencyStats([])).toBeNull()
  expect(latencyStats(Array.from({ length: 20 }, (_, i) => 20 - i))).toEqual({ p50: 10, p95: 19 })
})
