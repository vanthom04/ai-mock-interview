import { describe, expect, it } from "vitest"

import { createLlm } from "@/ai/create-llm"

const config = { GEMINI_API_KEY: "", GEMINI_MODEL: "gemini-test", NODE_ENV: "test" } as const

describe("createLlm", () => {
  it("dùng adapter giả khi chưa có khóa", async () => {
    await expect(createLlm(config).summarizeJd("JD")).resolves.toMatchObject({ modelId: "fake" })
  })

  it("mặc định trong test không đọc khóa thật từ .env", async () => {
    await expect(createLlm().summarizeJd("JD")).resolves.toMatchObject({ modelId: "fake" })
  })

  it("không cho chạy production bằng adapter giả", () => {
    expect(() => createLlm({ ...config, NODE_ENV: "production" })).toThrow("GEMINI_API_KEY")
  })
})
