import type { CvFileType } from "@mock-interview/contracts"

// Chặn zip bomb: DOCX nén ≤ 5 MB nhưng bung ra có thể rất lớn
// shortcut: tin dung lượng khai báo trong ZIP; giải nén trong worker có giới hạn bộ nhớ nếu cần chặt hơn
const MAX_DOCX_UNCOMPRESSED_BYTES = 25_000_000
const ZIP_LOCAL_HEADER = Buffer.from("PK\u0003\u0004")
const ZIP_CENTRAL_HEADER = Buffer.from("PK\u0001\u0002")

const declaredZipSize = (buffer: Buffer): number => {
  let total = 0
  let at = buffer.indexOf(ZIP_CENTRAL_HEADER)
  while (at !== -1 && at + 28 <= buffer.length) {
    total += buffer.readUInt32LE(at + 24)
    at = buffer.indexOf(ZIP_CENTRAL_HEADER, at + 4)
  }
  return total
}

const startsWith = (buffer: Buffer, prefix: Buffer) =>
  buffer.subarray(0, prefix.length).equals(prefix)

/** Đuôi file và chữ ký nội dung phải khớp nhau, ngược lại trả `null`. */
export const detectCvFileType = (fileName: string, buffer: Buffer): CvFileType | null => {
  const name = fileName.toLowerCase()

  if (name.endsWith(".pdf")) {
    return startsWith(buffer, Buffer.from("%PDF-")) ? "PDF" : null
  }

  const isDocx =
    name.endsWith(".docx") &&
    startsWith(buffer, ZIP_LOCAL_HEADER) &&
    buffer.includes("word/document.xml") &&
    declaredZipSize(buffer) <= MAX_DOCX_UNCOMPRESSED_BYTES

  return isDocx ? "DOCX" : null
}
