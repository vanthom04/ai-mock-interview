import type { CvFileType } from "@mock-interview/contracts"

import mammoth from "mammoth"
import { extractText, getDocumentProxy } from "unpdf"

const MAX_PDF_PAGES = 20
const MAX_PDF_IMAGE_PIXELS = 16_777_216

const extractPdfText = async (buffer: Buffer): Promise<string> => {
  // PDF.js chiếm luôn vùng nhớ được truyền vào nên đưa bản sao
  const pdf = await getDocumentProxy(new Uint8Array(buffer), {
    maxImageSize: MAX_PDF_IMAGE_PIXELS
  })

  try {
    if (pdf.numPages > MAX_PDF_PAGES) throw new Error("PDF has too many pages")
    const { text } = await extractText(pdf, { mergePages: true })
    return text
  } finally {
    await pdf.loadingTask.destroy()
  }
}

export const extractCvText = async (buffer: Buffer, fileType: CvFileType): Promise<string> => {
  if (fileType === "PDF") return extractPdfText(buffer)

  const { value } = await mammoth.extractRawText({ buffer })
  return value
}
