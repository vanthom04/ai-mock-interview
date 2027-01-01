import type { FastifyInstance } from "fastify"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { bearer, closeTestApp, getTestApp } from "../helpers/app.js"
import { buildDocx, buildPdf } from "../helpers/cv-files.js"
import { signTestToken } from "../helpers/jwt.js"

const mocks = vi.hoisted(() => ({
  findProfile: vi.fn(),
  create: vi.fn(),
  findOwned: vi.fn(),
  removeUnused: vi.fn(),
  discard: vi.fn(),
  markReady: vi.fn(),
  markFailed: vi.fn(),
  upload: vi.fn(),
  createDownloadUrl: vi.fn(),
  removeObject: vi.fn()
}))

vi.mock("@/modules/auth/user-profile-repository", () => ({
  createUserProfileRepository: () => ({ findByUserId: mocks.findProfile })
}))
vi.mock("@/modules/cv/cv-repository", () => ({
  createCvRepository: () => mocks
}))
vi.mock("@/lib/storage", () => ({
  storage: {
    upload: mocks.upload,
    remove: mocks.removeObject,
    createDownloadUrl: mocks.createDownloadUrl
  }
}))

const userId = "11111111-1111-4111-8111-111111111111"
const cvId = "44444444-4444-4444-8444-444444444444"
const savedAt = new Date("2026-12-04T00:00:00.000Z")
const longText = "Backend developer with three years of TypeScript and PostgreSQL experience"

const row = {
  id: cvId,
  userId,
  originalFileName: "cv.pdf",
  fileType: "PDF",
  fileSizeBytes: 100,
  storageKey: `users/${userId}/cvs/${cvId}.pdf`,
  parseStatus: "PROCESSING",
  parseErrorCode: null,
  profile: null,
  createdAt: savedAt
}

const multipart = (fileName: string, content: Buffer) => ({
  contentType: "multipart/form-data; boundary=xyz",
  payload: Buffer.concat([
    Buffer.from(
      `--xyz\r\nContent-Disposition: form-data; name="file"; filename="${fileName}"\r\nContent-Type: application/octet-stream\r\n\r\n`
    ),
    content,
    Buffer.from("\r\n--xyz--\r\n")
  ])
})

describe("/api/v1/cvs", () => {
  let app: FastifyInstance

  beforeAll(async () => {
    app = await getTestApp()
  })
  afterAll(closeTestApp)

  beforeEach(() => {
    vi.resetAllMocks()
    mocks.findProfile.mockResolvedValue({ userId })
    mocks.create.mockImplementation((values: object) => Promise.resolve({ ...row, ...values }))
    mocks.findOwned.mockResolvedValue(row)
    mocks.upload.mockResolvedValue(undefined)
    mocks.removeObject.mockResolvedValue(undefined)
    mocks.markReady.mockResolvedValue(undefined)
    mocks.markFailed.mockResolvedValue(undefined)
  })

  const authHeader = async () => bearer(await signTestToken({ sub: userId }))
  const get = async (url: string) => app.inject({ method: "GET", url, headers: await authHeader() })
  const remove = async () =>
    app.inject({ method: "DELETE", url: `/api/v1/cvs/${cvId}`, headers: await authHeader() })
  const upload = async (fileName: string, content: Buffer) => {
    const { contentType, payload } = multipart(fileName, content)
    return app.inject({
      method: "POST",
      url: "/api/v1/cvs",
      headers: { ...(await authHeader()), "content-type": contentType },
      payload
    })
  }

  it.each(["limit=0", "limit=51", "cursor=abc"])("từ chối phân trang sai %s", async (query) => {
    expect((await get(`/api/v1/cvs?${query}`)).statusCode).toBe(422)
  })

  it("không ký URL cho CV không thuộc người dùng", async () => {
    mocks.findOwned.mockResolvedValue(null)
    expect((await get(`/api/v1/cvs/${cvId}/download`)).statusCode).toBe(404)
    expect(mocks.createDownloadUrl).not.toHaveBeenCalled()
  })

  it("ẩn lỗi nội bộ khi không ký được URL", async () => {
    mocks.createDownloadUrl.mockRejectedValue(new Error("secret-key"))
    const res = await get(`/api/v1/cvs/${cvId}/download`)
    expect(res.statusCode).toBe(502)
    expect(res.body).not.toContain("secret-key")
  })

  describe("POST", () => {
    it("trả 201 PROCESSING, lưu file rồi phân tích nền", async () => {
      const res = await upload("CV của tôi.pdf", buildPdf(longText))

      expect(res.statusCode).toBe(201)
      expect(res.json().data).toMatchObject({
        originalFileName: "CV của tôi.pdf",
        fileType: "PDF",
        parseStatus: "PROCESSING",
        parseErrorCode: null,
        profile: null
      })
      expect(res.json().data).not.toHaveProperty("storageKey")

      const created = mocks.create.mock.calls[0]?.[0] as { id: string; storageKey: string }
      expect(created.storageKey).toBe(`users/${userId}/cvs/${created.id}.pdf`)
      expect(mocks.upload).toHaveBeenCalledWith(
        created.storageKey,
        expect.any(Buffer),
        "application/pdf"
      )
      await vi.waitFor(() => {
        expect(mocks.markReady).toHaveBeenCalledWith(
          created.id,
          expect.objectContaining({
            rawText: expect.stringContaining("Backend developer"),
            profile: {
              skills: [expect.objectContaining({ name: "TypeScript" })],
              projects: [],
              experience: [],
              education: [],
              gaps: expect.any(Array)
            },
            profileModelId: "fake",
            profileSchemaVersion: 1
          })
        )
      })
    })

    it.each([
      ["file gần như không có chữ (CV scan)", buildPdf("x"), "UNSUPPORTED_SCAN"],
      ["file hỏng", Buffer.from("%PDF-hỏng"), "CV_PARSE_FAILED"]
    ])("đánh dấu FAILED với %s", async (_name, content, code) => {
      const res = await upload("cv.pdf", content)

      expect(res.statusCode).toBe(201)
      await vi.waitFor(() => {
        expect(mocks.markFailed).toHaveBeenCalledWith(expect.any(String), code)
      })
      expect(mocks.markReady).not.toHaveBeenCalled()
    })

    it("từ chối file sai loại với 422 CV_INVALID_TYPE", async () => {
      const res = await upload("cv.pdf", buildDocx("x"))

      expect(res.statusCode).toBe(422)
      expect(res.json().error.code).toBe("CV_INVALID_TYPE")
      expect(mocks.create).not.toHaveBeenCalled()
      expect(mocks.upload).not.toHaveBeenCalled()
    })

    it("từ chối file quá 5 MB với 413", async () => {
      const res = await upload("cv.pdf", Buffer.alloc(5 * 1024 * 1024 + 1, "%PDF-"))

      expect(res.statusCode).toBe(413)
      expect(mocks.create).not.toHaveBeenCalled()
    })

    it("xóa dòng vừa tạo khi không đẩy được file lên bucket", async () => {
      mocks.upload.mockRejectedValue(new Error("S3 down"))

      const res = await upload("cv.pdf", buildPdf(longText))

      expect(res.statusCode).toBe(502)
      expect(mocks.discard).toHaveBeenCalledWith(expect.any(String))
      expect(mocks.markReady).not.toHaveBeenCalled()
    })

    it("trả 409 khi chưa có hồ sơ", async () => {
      mocks.findProfile.mockResolvedValue(undefined)

      const res = await upload("cv.pdf", buildPdf(longText))

      expect(res.statusCode).toBe(409)
      expect(res.json().error.code).toBe("PROFILE_REQUIRED")
      expect(mocks.create).not.toHaveBeenCalled()
    })
  })

  describe("GET", () => {
    it("trả CV của chủ sở hữu, không lộ storageKey", async () => {
      const res = await get(`/api/v1/cvs/${cvId}`)

      expect(res.statusCode).toBe(200)
      expect(res.json().data).toEqual({
        id: cvId,
        originalFileName: "cv.pdf",
        fileType: "PDF",
        fileSizeBytes: 100,
        parseStatus: "PROCESSING",
        parseErrorCode: null,
        profile: null,
        createdAt: savedAt.toISOString()
      })
      expect(mocks.findOwned).toHaveBeenCalledWith(cvId, userId)
    })

    it("trả 404 khi không có hoặc của người khác", async () => {
      mocks.findOwned.mockResolvedValue(undefined)

      expect((await get(`/api/v1/cvs/${cvId}`)).statusCode).toBe(404)
    })

    it("trả 422 khi cvId không phải uuid", async () => {
      expect((await get("/api/v1/cvs/abc")).statusCode).toBe(422)
      expect(mocks.findOwned).not.toHaveBeenCalled()
    })
  })

  it.each([
    ["GET", () => get(`/api/v1/cvs/${cvId}`)],
    ["DELETE", () => remove()]
  ])("%s trả 409 PROFILE_REQUIRED khi chưa có hồ sơ", async (_method, send) => {
    mocks.findProfile.mockResolvedValue(undefined)

    const res = await send()

    expect(res.statusCode).toBe(409)
    expect(res.json().error.code).toBe("PROFILE_REQUIRED")
    expect(mocks.findOwned).not.toHaveBeenCalled()
    expect(mocks.removeUnused).not.toHaveBeenCalled()
  })

  describe("DELETE", () => {
    it("xóa dòng và object, trả 204", async () => {
      mocks.removeUnused.mockResolvedValue({ storageKey: row.storageKey })

      const res = await remove()

      expect(res.statusCode).toBe(204)
      expect(mocks.removeUnused).toHaveBeenCalledWith(cvId, userId)
      expect(mocks.removeObject).toHaveBeenCalledWith(row.storageKey)
    })

    it("vẫn trả 204 khi xóa object lỗi, có thử lại", async () => {
      mocks.removeUnused.mockResolvedValue({ storageKey: row.storageKey })
      mocks.removeObject.mockRejectedValue(new Error("S3 down"))

      const res = await remove()

      expect(res.statusCode).toBe(204)
      expect(mocks.removeObject).toHaveBeenCalledTimes(2)
    })

    it.each([
      ["409 khi CV đang gắn với phiên chưa kết thúc", row, 409, "CONFLICT"],
      ["404 khi không có hoặc của người khác", undefined, 404, "NOT_FOUND"]
    ])("trả %s", async (_name, existing, status, code) => {
      mocks.removeUnused.mockResolvedValue(undefined)
      mocks.findOwned.mockResolvedValue(existing)

      const res = await remove()

      expect(res.statusCode).toBe(status)
      expect(res.json().error.code).toBe(code)
      expect(mocks.removeObject).not.toHaveBeenCalled()
    })
  })
})
