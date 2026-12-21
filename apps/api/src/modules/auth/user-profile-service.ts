import type { UpsertProfileBody, UserProfile } from "@mock-interview/contracts"

import type { UserProfileRepository } from "./user-profile-repository"

import { NotFoundError } from "@/common/errors"

type UserProfileRow = Awaited<ReturnType<UserProfileRepository["upsert"]>>

const toUserProfile = (row: UserProfileRow): UserProfile => ({
  fullName: row.fullName,
  targetRole: row.targetRole,
  experienceYears: row.experienceYears,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString()
})

export const createUserProfileService = (repository: UserProfileRepository) => ({
  async get(userId: string): Promise<UserProfile> {
    const profile = await repository.findByUserId(userId)
    if (profile === undefined) throw new NotFoundError("Profile")
    return toUserProfile(profile)
  },

  async upsert(userId: string, body: UpsertProfileBody): Promise<UserProfile> {
    const profile = await repository.upsert(userId, {
      ...body,
      fullName: body.fullName.trim().replace(/\s+/g, " ")
    })

    return toUserProfile(profile)
  }
})
