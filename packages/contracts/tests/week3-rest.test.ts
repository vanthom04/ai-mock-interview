import { Value } from "typebox/value"
import { describe, expect, it } from "vitest"

import {
  CreateInterviewBodySchema,
  CreateJobDescriptionBodySchema,
  CV_MAX_FILE_SIZE_BYTES,
  CvParamsSchema,
  CvResponseSchema,
  InterviewResponseSchema,
  JobDescriptionResponseSchema,
  UpsertProfileBodySchema,
  UserProfileResponseSchema
} from "../src"

const id = "3f2b8c1e-9a4d-4e6f-8b2a-1c5d7e9f0a3b"
const createdAt = "2026-12-04T00:00:00.000Z"
const meta = { correlationId: "req-1" }
const envelope = (data: object) => ({ data, error: null, meta })

describe("UpsertProfileBodySchema", () => {
  const body = { fullName: "Người Dùng Thử", targetRole: "BACKEND", experienceYears: 0 }

  it("chấp nhận hồ sơ hợp lệ", () => {
    expect(Value.Check(UpsertProfileBodySchema, body)).toBe(true)
  })

  it.each([
    ["tên rỗng", { fullName: "" }],
    ["tên toàn khoảng trắng", { fullName: " \t\n " }],
    ["tên quá 100 ký tự", { fullName: "a".repeat(101) }],
    ["vị trí lạ", { targetRole: "DEVOPS" }],
    ["số năm âm", { experienceYears: -1 }],
    ["số năm quá 50", { experienceYears: 51 }],
    ["số năm lẻ", { experienceYears: 1.5 }]
  ])("từ chối %s", (_name, override) => {
    expect(Value.Check(UpsertProfileBodySchema, { ...body, ...override })).toBe(false)
  })

  it("chấp nhận response hồ sơ", () => {
    const data = { ...body, createdAt, updatedAt: createdAt }
    expect(Value.Check(UserProfileResponseSchema, envelope(data))).toBe(true)
  })
})

describe("CV", () => {
  const cv = {
    id,
    originalFileName: "cv.pdf",
    fileType: "PDF",
    fileSizeBytes: 1024,
    parseStatus: "PROCESSING",
    parseErrorCode: null,
    profile: null,
    createdAt
  }

  it("giới hạn file là 5 MB", () => {
    expect(CV_MAX_FILE_SIZE_BYTES).toBe(5_242_880)
  })

  it("chấp nhận response CV, kể cả khi parse lỗi", () => {
    expect(Value.Check(CvResponseSchema, envelope(cv))).toBe(true)
    const failed = { ...cv, parseStatus: "FAILED", parseErrorCode: "UNSUPPORTED_SCAN" }
    expect(Value.Check(CvResponseSchema, envelope(failed))).toBe(true)
  })

  it("từ chối loại file lạ và file quá lớn", () => {
    expect(Value.Check(CvResponseSchema, envelope({ ...cv, fileType: "PNG" }))).toBe(false)
    const tooBig = { ...cv, fileSizeBytes: CV_MAX_FILE_SIZE_BYTES + 1 }
    expect(Value.Check(CvResponseSchema, envelope(tooBig))).toBe(false)
  })

  it("cvId phải là uuid", () => {
    expect(Value.Check(CvParamsSchema, { cvId: id })).toBe(true)
    expect(Value.Check(CvParamsSchema, { cvId: "1" })).toBe(false)
  })
})

describe("Job description", () => {
  it("title là tùy chọn", () => {
    expect(Value.Check(CreateJobDescriptionBodySchema, { rawText: "Tuyển Backend" })).toBe(true)
  })

  it.each([
    ["rawText rỗng", { rawText: "" }],
    ["rawText toàn khoảng trắng", { rawText: "   " }],
    ["rawText quá 20.000 ký tự", { rawText: "a".repeat(20_001) }],
    ["title quá 120 ký tự", { rawText: "a", title: "a".repeat(121) }]
  ])("từ chối %s", (_name, body) => {
    expect(Value.Check(CreateJobDescriptionBodySchema, body)).toBe(false)
  })

  it("chấp nhận response JD không có title", () => {
    const summary = {
      title: null,
      responsibilities: [],
      requiredSkills: [],
      niceToHave: [],
      seniorityHints: []
    }
    const data = { id, title: null, summary, createdAt }
    expect(Value.Check(JobDescriptionResponseSchema, envelope(data))).toBe(true)
  })
})

describe("Tạo phiên", () => {
  const body = {
    cvId: id,
    role: "FULLSTACK",
    level: "MIDDLE",
    interviewType: "MIXED",
    durationMinutes: 30,
    language: "vi"
  }

  it("chấp nhận cấu hình không có JD", () => {
    expect(Value.Check(CreateInterviewBodySchema, body)).toBe(true)
  })

  it("CV là bắt buộc", () => {
    const { cvId: _cvId, ...withoutCv } = body
    expect(Value.Check(CreateInterviewBodySchema, withoutCv)).toBe(false)
  })

  it.each([
    ["thời lượng lạ", { durationMinutes: 20 }],
    ["cấp độ kiểu frontend cũ", { level: "mid" }],
    ["loại kiểu frontend cũ", { interviewType: "comprehensive" }],
    ["ngôn ngữ lạ", { language: "fr" }],
    ["jdId không phải uuid", { jdId: "abc" }]
  ])("từ chối %s", (_name, override) => {
    expect(Value.Check(CreateInterviewBodySchema, { ...body, ...override })).toBe(false)
  })

  it("response chỉ nhận trạng thái DRAFT hoặc READY", () => {
    const data = {
      ...body,
      id,
      jdId: null,
      storeAudio: false,
      status: "READY",
      version: 1,
      createdAt
    }
    expect(Value.Check(InterviewResponseSchema, envelope(data))).toBe(true)
    const running = { ...data, status: "IN_PROGRESS" }
    expect(Value.Check(InterviewResponseSchema, envelope(running))).toBe(false)
  })
})
