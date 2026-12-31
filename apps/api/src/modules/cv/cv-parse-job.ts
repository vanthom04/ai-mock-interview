import {
  CANDIDATE_PROFILE_SCHEMA_VERSION,
  type CandidateProfile,
  type CvFileType
} from "@mock-interview/contracts"

import type { LlmPort } from "@/ai/ports/llm-port"
import type { UsageRecorder } from "@/ai/usage-recorder"
import type { CvRepository } from "./cv-repository"

import { cleanText } from "@/common/clean-text"
import { extractCvText } from "./extract-text"

// Ít chữ hơn mức này coi như CV dạng ảnh scan (ngoài phạm vi, không OCR)
const MIN_CV_TEXT_LENGTH = 50

export interface CvParseInput {
  userId: string
  cvId: string
  buffer: Buffer
  fileType: CvFileType
}

interface CvParseDependencies {
  repository: Pick<CvRepository, "markReady" | "markFailed">
  usageFor: UsageRecorder
  llm: Pick<LlmPort, "analyzeCv">
}

// PDF/DOCX có thể tách dòng giữa một đoạn trích hoặc dùng Unicode tổ hợp.
const normalizeQuote = (text: string) => text.normalize("NFC").replace(/\s+/gu, " ").trim()

export const filterCvEvidence = (profile: CandidateProfile, rawText: string): CandidateProfile => {
  const source = normalizeQuote(rawText)
  const supported = ({ evidence }: { evidence: string }) => {
    const quote = normalizeQuote(evidence)
    return quote.length > 0 && source.includes(quote)
  }
  return {
    skills: profile.skills.filter(supported),
    experience: profile.experience.filter(supported),
    projects: profile.projects.filter(supported),
    education: profile.education.filter(supported),
    gaps: profile.gaps
  }
}

export const parseCv = async (
  { repository, llm, usageFor }: CvParseDependencies,
  { userId, cvId, buffer, fileType }: CvParseInput
): Promise<void> => {
  try {
    const rawText = cleanText(await extractCvText(buffer, fileType))
    if (rawText.length < MIN_CV_TEXT_LENGTH) {
      await repository.markFailed(cvId, "UNSUPPORTED_SCAN")
      return
    }

    const profile = await llm.analyzeCv(rawText, usageFor(userId, "CV_PROFILE"))
    const evidenced = filterCvEvidence(profile.data, rawText)
    const { skills, experience, projects, education } = evidenced
    // Tài liệu không phải CV hoặc CV không có gì để hỏi: không cho tạo phiên
    if ([skills, experience, projects, education].every((items) => items.length === 0)) {
      await repository.markFailed(cvId, "CV_NO_CONTENT")
      return
    }

    await repository.markReady(cvId, {
      rawText,
      profile: evidenced,
      profileSchemaVersion: CANDIDATE_PROFILE_SCHEMA_VERSION,
      profilePromptVersion: profile.promptVersion,
      profileModelId: profile.modelId
    })
  } catch (error) {
    await repository.markFailed(cvId, "CV_PARSE_FAILED")
    throw error
  }
}
