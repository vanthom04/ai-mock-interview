import { randomUUID } from "node:crypto"
import { afterAll, beforeAll, expect, it, vi } from "vitest"
import type { ReportState } from "@mock-interview/contracts"
import { createFakeLlm } from "@/ai/adapters/fake/fake-llm"
import * as provider from "@/ai/create-llm"
import { db, closeDatabase } from "@/db/client"
import * as repositories from "@/modules/evaluation/report-repository"
import { createReportService } from "@/modules/evaluation/report-service"
import { bearer, getTestApp, closeTestApp } from "../helpers/app"
import { signTestToken } from "../helpers/jwt"

const sql = db.$client
const userId = randomUUID()
const fake = createFakeLlm()
const evaluate = vi.fn(fake.evaluateInterview)
const repository = repositories.createReportRepository(db)

beforeAll(async () => {
  vi.spyOn(repositories, "createReportRepository").mockReturnValue(repository)
  vi.spyOn(provider, "createLlm").mockReturnValue({ ...fake, evaluateInterview: evaluate })
  await sql`INSERT INTO neon_auth."user"(id) VALUES(${userId})`
  await sql`INSERT INTO user_profiles(user_id,full_name,target_role,experience_years) VALUES(${userId},'An','BACKEND',1)`
  await getTestApp()
})
afterAll(async () => {
  vi.restoreAllMocks()
  await closeTestApp()
  await closeDatabase()
})

const seed = async (count = 2) => {
  const id = randomUUID()
  await sql`INSERT INTO interview_sessions(id,user_id,status,role,level,interview_type,duration_minutes,language,max_questions,max_follow_ups_per_question,max_follow_ups_total,context_snapshot,started_at)
 VALUES(${id},${userId},'IN_PROGRESS','BACKEND','FRESHER','MIXED',30,'vi',12,2,6,'{"candidate":{},"jd":null}',now())`
  for (let i = 1; i <= count; i++) {
    await sql`INSERT INTO interview_turns(session_id,sequence_no,main_question_no,kind,question_text,question_meta,asked_at,status,answer_text,answered_at)
 VALUES(${id},${i},${i},'MAIN','Câu hỏi?','{}',now(),'ANSWERED','Câu trả lời',now())`
  }
  return id
}
const request = async (id: string, path = "/report") => {
  const app = await getTestApp()
  return app.inject({
    method: path === "/report" || !path ? "GET" : "POST",
    url: "/api/v1/interviews/" + id + path,
    headers: bearer(await signTestToken({ sub: userId }))
  })
}
const state = async (id: string) => {
  const response = await request(id)
  expect(response.statusCode).toBe(200)
  return response.json<{ data: ReportState }>().data
}

it("T12: khôi phục lúc đang chấm, tác vụ cũ trả muộn không ghi đè báo cáo", async () => {
  const id = await seed()
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  evaluate.mockImplementationOnce(async (context) => {
    await gate
    const result = await fake.evaluateInterview(context)
    return { ...result, data: { ...result.data, summary: "Tác vụ cũ" } }
  })
  expect((await request(id, "/finish")).json().data.status).toBe("COMPLETING")
  await vi.waitFor(() => {
    expect(evaluate).toHaveBeenCalledOnce()
  })
  expect(await state(id)).toEqual({ status: "PENDING" })
  // Mô phỏng tiến trình mới với hàng đợi rỗng, chỉ xử lý phiên của test này.
  const complete = vi.spyOn(repository, "complete")
  const restarted = createReportService({
    repository: {
      ...repository,
      complete,
      pending: async () => (await repository.pending()).filter((job) => job.id === id)
    },
    llm: fake,
    usageFor: () => vi.fn(),
    logError: vi.fn()
  })
  await restarted.recover()
  await vi.waitFor(async () => {
    expect(await state(id)).toMatchObject({
      status: "READY",
      report: { overallScore: 7, coverage: 1, confidence: 0.33 }
    })
  })
  release()
  await vi.waitFor(() => {
    expect(complete.mock.settledResults[1]?.type).toBe("fulfilled")
  })
  expect(complete).toHaveBeenCalledTimes(2)
  const rows = await sql<
    { report: { summary: string } }[]
  >`select report from evaluation_reports where session_id=${id} and is_current`
  expect(rows).toHaveLength(1)
  expect(rows[0]?.["report"].summary).not.toBe("Tác vụ cũ")
  expect((await request(id, "/report/retry")).statusCode).toBe(409)
})

it("T13: chấm lỗi cho phép thử lại đúng một lần khi hai tab gửi đồng thời", async () => {
  const id = await seed()
  evaluate.mockRejectedValueOnce(new Error("lỗi tạm thời"))
  await request(id, "/finish")
  await vi.waitFor(async () => {
    expect(await state(id)).toEqual({
      status: "FAILED",
      failureCode: "REPORT_GENERATION_FAILED",
      canRetry: true
    })
  })
  const results = await Promise.all([request(id, "/report/retry"), request(id, "/report/retry")])
  expect(results.map((r) => r.statusCode).sort()).toEqual([200, 409])
  await vi.waitFor(async () => {
    expect(await state(id)).toMatchObject({ status: "READY" })
  })
  const [session] = await sql`select status,failure_code from interview_sessions where id=${id}`
  expect(session).toMatchObject({ status: "COMPLETED", failure_code: null })
  await vi.waitFor(async () => {
    expect(
      await sql`select id from ai_usage_events where task='FINAL_REPORT' and session_id=${id}`
    ).toHaveLength(1)
  })
})

it("T13: thiếu dữ liệu vẫn xem transcript, không tạo báo cáo và không cho thử lại", async () => {
  const id = await seed(1)
  expect((await request(id)).statusCode).toBe(409)
  await request(id, "/finish")
  await vi.waitFor(async () => {
    expect(await state(id)).toEqual({
      status: "FAILED",
      failureCode: "INSUFFICIENT_EVIDENCE",
      canRetry: false
    })
  })
  expect((await request(id, "/report/retry")).statusCode).toBe(409)
  expect((await request(id, "")).json().data.turns[0].answerText).toBe("Câu trả lời")
  expect(await sql`select id from evaluation_reports where session_id=${id}`).toHaveLength(0)
})
