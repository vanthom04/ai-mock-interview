import { randomUUID } from "node:crypto"
import { eq } from "drizzle-orm"
import { afterAll, beforeAll, expect, it, vi } from "vitest"

import { createFakeLlm } from "@/ai/adapters/fake/fake-llm"
import { createGeminiLlm } from "@/ai/adapters/gemini/gemini-llm"
import { createUsageRecorder } from "@/ai/usage-recorder"
import { closeDatabase, db } from "@/db/client"
import { aiUsageEvents } from "@/db/schema"
import { parseCv } from "@/modules/cv/cv-parse-job"
import { createCvRepository } from "@/modules/cv/cv-repository"
import { getTestApp, closeTestApp, bearer } from "../helpers/app"
import { buildDocx } from "../helpers/cv-files"
import { signTestToken } from "../helpers/jwt"

const sql = db.$client
const userId = randomUUID()
const cvId = randomUUID()
const secret = "NOI-DUNG-RIENG-TU"
const warn = vi.fn()
const usageFor = createUsageRecorder(db, { warn })
const events = () => db.select().from(aiUsageEvents).where(eq(aiUsageEvents.userId, userId))

beforeAll(async () => {
  await sql`INSERT INTO neon_auth."user"(id) VALUES (${userId})`
  await sql`INSERT INTO user_profiles(user_id,full_name,target_role,experience_years) VALUES(${userId},'An','BACKEND',1)`
})

afterAll(async () => {
  await closeTestApp()
  await closeDatabase()
})

it("ghi từng lần gọi Gemini, kể cả khi đầu ra sai và phải thử lại", async () => {
  const summary = await createFakeLlm().summarizeJd(secret)
  const reply = (data: unknown, count: number) =>
    Response.json({
      candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(data) }] } }],
      modelVersion: "model-v1",
      usageMetadata: { promptTokenCount: count, candidatesTokenCount: 4, thoughtsTokenCount: 2 }
    })
  const fetchFn = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(reply(secret, 10))
    .mockResolvedValueOnce(reply(summary.data, 15))
  const llm = createGeminiLlm({ apiKey: secret, model: "model", fetchFn })
  await llm.summarizeJd(secret, usageFor(userId, "JD_SUMMARY"))
  await vi.waitFor(async () => {
    const rows = (await events()).filter((row) => row.provider === "gemini")
    expect(rows).toHaveLength(2)
    expect(rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ outcome: "INVALID_OUTPUT", inputTokens: 10 }),
        expect.objectContaining({ outcome: "OK", inputTokens: 15 })
      ])
    )
    for (const row of rows) {
      expect(row).toMatchObject({
        modelId: "model-v1",
        task: "JD_SUMMARY",
        sessionId: null,
        outputTokens: 6,
        estimatedCostUsd: null
      })
      expect(row.latencyMs).toBeGreaterThanOrEqual(0)
    }
    expect(JSON.stringify(rows)).not.toContain(secret)
  })
})

it("gắn phiên cho kế hoạch và câu hỏi, không lưu CV, JD hoặc nội dung trả lời", async () => {
  await sql`INSERT INTO cv_documents(id,user_id,original_file_name,file_type,file_size_bytes,storage_key)
  VALUES(${cvId},${userId},'a.docx','DOCX',100,${cvId})`
  await parseCv(
    { repository: createCvRepository(db), llm: createFakeLlm(), usageFor },
    { userId, cvId, fileType: "DOCX", buffer: buildDocx(secret.repeat(5)) }
  )
  const app = await getTestApp()
  const headers = bearer(await signTestToken({ sub: userId }))
  const post = (path: string, payload?: object) =>
    app.inject({ method: "POST", url: "/api/v1/" + path, headers, ...(payload ? { payload } : {}) })
  const jd = await post("job-descriptions", { rawText: secret })
  expect(jd.statusCode).toBe(201)
  const session = await post("interviews", {
    cvId,
    jdId: jd.json<{ data: { id: string } }>().data.id,
    role: "BACKEND",
    level: "FRESHER",
    interviewType: "TECHNICAL",
    durationMinutes: 30,
    language: "vi"
  })
  expect(session.statusCode).toBe(201)
  const sessionId = session.json<{ data: { id: string } }>().data.id
  const start = await post(`interviews/${sessionId}/start`)
  expect(start.statusCode).toBe(200)
  const turnId = start.json<{ data: { turns: [{ id: string }] } }>().data.turns[0].id
  const answer = await post(`interviews/${sessionId}/turns/${turnId}/answer`, {
    answerText: secret
  })
  expect(answer.statusCode).toBe(200)
  await vi.waitFor(async () => {
    const rows = (await events()).filter((row) => row.provider === "fake")
    expect(rows.map((row) => row.task).sort()).toEqual([
      "CV_PROFILE",
      "INTERVIEW_PLAN",
      "JD_SUMMARY",
      "NEXT_QUESTION"
    ])
    for (const row of rows) {
      expect(row).toMatchObject({
        sessionId: row.task === "NEXT_QUESTION" || row.task === "INTERVIEW_PLAN" ? sessionId : null,
        outcome: "OK",
        modelId: "fake",
        inputTokens: null,
        outputTokens: null,
        estimatedCostUsd: null
      })
    }
    expect(JSON.stringify(rows)).not.toContain(secret)
  })
})

it("vi phạm khóa ngoại khi ghi usage không làm hỏng kết quả AI", async () => {
  const logger = { warn: vi.fn() }
  const listener = createUsageRecorder(db, logger)(randomUUID(), "JD_SUMMARY")
  await expect(createFakeLlm().summarizeJd(secret, listener)).resolves.toMatchObject({
    modelId: "fake"
  })
  await vi.waitFor(() => {
    expect(logger.warn).toHaveBeenCalledExactlyOnceWith("Không ghi được thống kê AI")
  })
})
