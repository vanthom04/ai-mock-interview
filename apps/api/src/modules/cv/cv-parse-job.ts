import { CANDIDATE_PROFILE_SCHEMA_VERSION, type CvFileType } from "@mock-interview/contracts"

import type { LlmPort } from "@/ai/ports/llm-port"
import type { CvRepository } from "./cv-repository"

import { cleanText } from "@/common/clean-text"
import { extractCvText } from "./extract-text"

// Ít chữ hơn mức này coi như CV dạng ảnh scan (ngoài phạm vi, không OCR)
const MIN_CV_TEXT_LENGTH = 50

export interface CvParseInput {
  cvId: string
  buffer: Buffer
  fileType: CvFileType
}

interface CvParseDependencies {
  repository: Pick<CvRepository, "markReady" | "markFailed">
  llm: Pick<LlmPort, "analyzeCv">
}

export const parseCv = async (
  { repository, llm }: CvParseDependencies,
  { cvId, buffer, fileType }: CvParseInput
): Promise<void> => {
  try {
    const rawText = cleanText(await extractCvText(buffer, fileType))
    if (rawText.length < MIN_CV_TEXT_LENGTH) {
      await repository.markFailed(cvId, "UNSUPPORTED_SCAN")
      return
    }

    const profile = await llm.analyzeCv(rawText)
    await repository.markReady(cvId, {
      rawText,
      profile: profile.data,
      profileSchemaVersion: CANDIDATE_PROFILE_SCHEMA_VERSION,
      profilePromptVersion: profile.promptVersion,
      profileModelId: profile.modelId
    })
  } catch (error) {
    await repository.markFailed(cvId, "CV_PARSE_FAILED")
    throw error
  }
}
