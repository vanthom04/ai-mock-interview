import { randomUUID } from "node:crypto"

import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { closeDatabase, db } from "@/db/client"
import { bearer, closeTestApp, getTestApp } from "../helpers/app"
import { signTestToken } from "../helpers/jwt"

const sql = db.$client
const owner = randomUUID()
const other = randomUUID()
const cv = randomUUID()
const otherCv = randomUUID()
const jd = randomUUID()
const session = randomUUID()
const otherSession = randomUUID()
const turn = randomUUID()

const start = (id: string) => sql`UPDATE interview_sessions SET status = 'IN_PROGRESS',
  context_snapshot = '{}', started_at = now() WHERE id = ${id}`

const insertSession = (id: string, user: string, cvId: string, jdId: string | null) =>
  sql`INSERT INTO interview_sessions
    (id, user_id, cv_id, jd_id, role, level, interview_type, duration_minutes, language,
     max_questions, max_follow_ups_per_question, max_follow_ups_total)
    VALUES (${id}, ${user}, ${cvId}, ${jdId}, 'BACKEND', 'FRESHER', 'TECHNICAL', 30, 'vi', 5, 1, 2)`

beforeAll(async () => {
  await sql`INSERT INTO neon_auth."user" (id) VALUES (${owner}), (${other})`
  await sql`INSERT INTO user_profiles (user_id, full_name, target_role, experience_years)
    VALUES (${owner}, 'An', 'BACKEND', 1), (${other}, 'Bình', 'BACKEND', 2)`
  await sql`INSERT INTO cv_documents (id, user_id, original_file_name, file_type, file_size_bytes, storage_key)
    VALUES (${cv}, ${owner}, 'a.pdf', 'PDF', 100, ${cv}),
           (${otherCv}, ${other}, 'b.pdf', 'PDF', 100, ${otherCv})`
  await sql`INSERT INTO job_descriptions
    (id, user_id, raw_text, summary, summary_schema_version, summary_prompt_version, summary_model_id)
    VALUES (${jd}, ${owner}, 'Backend', '{}', 1, 'v1', 'test')`
  await insertSession(session, owner, cv, jd)
  await insertSession(otherSession, other, otherCv, null)
  await start(otherSession)
  await sql`INSERT INTO interview_turns
    (id, session_id, sequence_no, main_question_no, kind, question_text, question_meta, asked_at)
    VALUES (${turn}, ${session}, 1, 1, 'MAIN', 'Giới thiệu bản thân', '{}', now())`
})

afterAll(async () => {
  await closeTestApp()
  await closeDatabase()
})

describe("Ràng buộc PostgreSQL", () => {
  it("từ chối tên chỉ có khoảng trắng", async () => {
    await expect(
      sql`UPDATE user_profiles SET full_name = '  ' WHERE user_id = ${owner}`
    ).rejects.toMatchObject({
      code: "23514",
      constraint_name: "user_profiles_full_name_not_blank_chk"
    })
  })

  it("không cho gắn CV hoặc JD của người khác", async () => {
    await expect(insertSession(randomUUID(), other, cv, null)).rejects.toMatchObject({
      code: "23503",
      constraint_name: "interview_sessions_cv_owner_fk"
    })
    await expect(insertSession(randomUUID(), other, otherCv, jd)).rejects.toMatchObject({
      code: "23503",
      constraint_name: "interview_sessions_jd_owner_fk"
    })
  })

  it("mỗi người chỉ có một phiên đang chạy", async () => {
    const second = randomUUID()
    await insertSession(second, other, otherCv, null)
    await expect(start(second)).rejects.toMatchObject({
      code: "23505",
      constraint_name: "interview_sessions_one_active_per_user_uq"
    })
  })
})

describe("T17 – phân quyền tài nguyên", () => {
  const base = `/interviews/${session}`
  const config = {
    role: "BACKEND",
    level: "FRESHER",
    interviewType: "TECHNICAL",
    durationMinutes: 30,
    language: "vi"
  }

  it("chủ sở hữu đọc được CV, phiên và lượt hỏi", async () => {
    const app = await getTestApp()
    const headers = bearer(await signTestToken({ sub: owner }))
    const response = await app.inject({ url: `/api/v1${base}`, headers })
    expect(response.statusCode).toBe(200)
    expect(response.body).toContain(turn)
    expect((await app.inject({ url: `/api/v1/cvs/${cv}`, headers })).statusCode).toBe(200)
  })

  it.each([
    { method: "GET", path: `/cvs/${cv}` },
    { method: "DELETE", path: `/cvs/${cv}` },
    { method: "GET", path: base },
    { method: "POST", path: `${base}/start` },
    { method: "POST", path: `${base}/next-question` },
    { method: "POST", path: `${base}/finish` },
    { method: "POST", path: `${base}/turns/${turn}/answer`, payload: { answerText: "Trả lời" } },
    {
      method: "POST",
      path: `/interviews/${otherSession}/turns/${turn}/answer`,
      payload: { answerText: "Trả lời" }
    },
    { method: "POST", path: "/interviews", payload: { ...config, cvId: cv } },
    { method: "POST", path: "/interviews", payload: { ...config, cvId: otherCv, jdId: jd } }
  ] as const)("$method $path trả 404 khi truy cập chéo", async (request) => {
    const app = await getTestApp()
    const headers = bearer(await signTestToken({ sub: other }))
    const response = await app.inject({
      method: request.method,
      url: `/api/v1${request.path}`,
      headers,
      ...("payload" in request ? { payload: request.payload } : {})
    })
    expect(response.statusCode).toBe(404)
  })
})
