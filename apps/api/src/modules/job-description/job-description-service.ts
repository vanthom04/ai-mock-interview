import {
  JD_SUMMARY_SCHEMA_VERSION,
  type CreateJobDescriptionBody,
  type JobDescription
} from "@mock-interview/contracts"

import type { LlmPort } from "@/ai/ports/llm-port"
import type { UsageRecorder } from "@/ai/usage-recorder"
import type { UserProfileRepository } from "@/modules/auth/user-profile-repository"
import type { JobDescriptionRepository } from "./job-description-repository"

import { cleanText } from "@/common/clean-text"
import { ProfileRequiredError, ValidationError } from "@/common/errors"

interface JobDescriptionDependencies {
  repository: JobDescriptionRepository
  profileRepository: Pick<UserProfileRepository, "findByUserId">
  usageFor: UsageRecorder
  llm: Pick<LlmPort, "summarizeJd">
}

export const createJobDescriptionService = ({
  repository,
  profileRepository,
  llm,
  usageFor
}: JobDescriptionDependencies) => ({
  async create(userId: string, body: CreateJobDescriptionBody): Promise<JobDescription> {
    // Kiểm tra trước khi gọi AI để không tốn phí cho request chắc chắn bị từ chối
    if ((await profileRepository.findByUserId(userId)) === undefined) {
      throw new ProfileRequiredError()
    }

    const rawText = cleanText(body.rawText)
    if (rawText === "") {
      throw new ValidationError([{ instancePath: "/rawText", message: "must not be blank" }])
    }
    const title = cleanText(body.title ?? "")

    const summary = await llm.summarizeJd(rawText, usageFor(userId, "JD_SUMMARY"))
    const saved = await repository.create({
      userId,
      title: title === "" ? null : title,
      rawText,
      summary: summary.data,
      summarySchemaVersion: JD_SUMMARY_SCHEMA_VERSION,
      summaryPromptVersion: summary.promptVersion,
      summaryModelId: summary.modelId
    })

    return {
      id: saved.id,
      title: saved.title,
      summary: saved.summary,
      createdAt: saved.createdAt.toISOString()
    }
  }
})
