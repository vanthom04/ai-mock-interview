import { describe, expect, it } from "vitest"

import { detectCvFileType } from "@/modules/cv/file-signature"
import { extractCvText } from "@/modules/cv/extract-text"
import { buildDocx, buildPdf, buildZip } from "../../helpers/cv-files.js"

const pdf = buildPdf("Backend developer with TypeScript")
const docx = buildDocx("Lập trình viên TypeScript")

describe("detectCvFileType", () => {
  it.each([
    ["cv.pdf", pdf, "PDF"],
    ["CV.PDF", pdf, "PDF"],
    ["cv.docx", docx, "DOCX"]
  ])("nhận %s", (name, buffer, expected) => {
    expect(detectCvFileType(name, buffer)).toBe(expected)
  })

  it.each([
    ["đuôi lạ", "cv.txt", pdf],
    ["không có đuôi", "cv", pdf],
    ["đổi đuôi thành pdf", "cv.pdf", docx],
    ["nội dung không phải pdf", "cv.pdf", Buffer.from("hello")],
    ["zip không phải docx", "cv.docx", buildZip({ "a.txt": "x" })],
    ["docx bung ra quá lớn", "cv.docx", buildZip({ "word/document.xml": "a".repeat(30_000_000) })]
  ])("từ chối khi %s", (_name, fileName, buffer) => {
    expect(detectCvFileType(fileName, buffer)).toBeNull()
  })
})

describe("extractCvText", () => {
  it("đọc chữ từ PDF mà không làm hỏng buffer gốc", async () => {
    const copy = Buffer.from(pdf)

    await expect(extractCvText(pdf, "PDF")).resolves.toContain("Backend developer")
    expect(pdf.equals(copy)).toBe(true)
  })

  it("đọc chữ tiếng Việt từ DOCX", async () => {
    await expect(extractCvText(docx, "DOCX")).resolves.toContain("Lập trình viên TypeScript")
  })

  it("ném lỗi với file hỏng", async () => {
    await expect(extractCvText(Buffer.from("%PDF-hỏng"), "PDF")).rejects.toThrow()
  })
})
