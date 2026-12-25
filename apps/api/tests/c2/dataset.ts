import { readFileSync } from "node:fs"
import { Type } from "typebox"
import { Value } from "typebox/value"
import {
  CandidateProfileSchema,
  InterviewLevelSchema,
  InterviewRoleSchema,
  JdSummarySchema,
  LanguageSchema
} from "@mock-interview/contracts"
import { cleanText } from "@/common/clean-text"
import { extractCvText } from "@/modules/cv/extract-text"
import { detectCvFileType } from "@/modules/cv/file-signature"

export const ROOT = new URL("../../../../docs/datasets/c2/", import.meta.url)
const Sample = Type.Object({
  id: Type.String({ pattern: "^[0-9]{2}-[a-z]+-[a-z]+-(vi|en)$" }),
  cv: Type.String({ pattern: "^[a-z0-9-]+[.](pdf|docx)$" }),
  role: InterviewRoleSchema,
  level: InterviewLevelSchema,
  language: LanguageSchema,
  profile: CandidateProfileSchema,
  jd: JdSummarySchema
})
const labels: unknown = JSON.parse(readFileSync(new URL("labels.json", ROOT), "utf8"))
if (!Value.Check(Type.Array(Sample, { minItems: 10, maxItems: 10 }), labels))
  throw new Error("Nhãn C2 sai contract")
export const samples = labels

export async function readCv(file: string) {
  const buffer = readFileSync(new URL("cv/" + file, ROOT))
  const type = detectCvFileType(file, buffer)
  if (!type) throw new Error("Định dạng CV không hợp lệ: " + file)
  return cleanText(await extractCvText(buffer, type))
}
