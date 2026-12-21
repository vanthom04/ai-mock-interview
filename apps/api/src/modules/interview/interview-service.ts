import type { CreateInterviewBody, Interview } from "@mock-interview/contracts"

import type { CvRepository } from "@/modules/cv/cv-repository"
import type { UserProfileRepository } from "@/modules/auth/user-profile-repository"
import type { JobDescriptionRepository } from "@/modules/job-description/job-description-repository"
import type { InterviewRepository } from "./interview-repository"

import { CvParseFailedError, NotFoundError, ProfileRequiredError } from "@/common/errors"
import { INTERVIEW_LIMITS } from "./domain/interview-limits"

interface InterviewDependencies {
  repository: InterviewRepository
  profileRepository: Pick<UserProfileRepository, "findByUserId">
  cvRepository: CvRepository
  jobDescriptionRepository: Pick<JobDescriptionRepository, "findOwned">
}

export const createInterviewService = ({
  repository,
  profileRepository,
  cvRepository,
  jobDescriptionRepository
}: InterviewDependencies) => ({
  async create(userId: string, body: CreateInterviewBody): Promise<Interview> {
    if ((await profileRepository.findByUserId(userId)) === undefined) {
      throw new ProfileRequiredError()
    }

    const cv = await cvRepository.findOwned(body.cvId, userId)
    if (cv === undefined) throw new NotFoundError("CV")
    if (cv.parseStatus === "FAILED") throw new CvParseFailedError()

    const jdId = body.jdId ?? null
    if (jdId !== null && (await jobDescriptionRepository.findOwned(jdId, userId)) === undefined) {
      throw new NotFoundError("Job description")
    }

    // CV chưa phân tích xong thì phiên chờ ở DRAFT
    const status = cv.parseStatus === "READY" ? "READY" : "DRAFT"
    const config = {
      cvId: body.cvId,
      jdId,
      role: body.role,
      level: body.level,
      interviewType: body.interviewType,
      durationMinutes: body.durationMinutes,
      language: body.language,
      storeAudio: body.storeAudio ?? false
    }
    const saved = await repository.create({ ...config, ...INTERVIEW_LIMITS, userId, status })

    return {
      ...config,
      id: saved.id,
      status,
      version: saved.version,
      createdAt: saved.createdAt.toISOString()
    }
  }
})
