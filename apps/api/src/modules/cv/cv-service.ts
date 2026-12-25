import type { Cv, CvDownload, CvFileType, CvListItem, CvListQuery } from "@mock-interview/contracts"

import type { UserProfileRepository } from "@/modules/auth/user-profile-repository"
import type { CvRepository } from "./cv-repository"
import type { CvParseInput } from "./cv-parse-job"

import { randomUUID } from "node:crypto"

import { cleanText } from "@/common/clean-text"
import {
  BadGatewayError,
  ConflictError,
  CvInvalidTypeError,
  NotFoundError,
  ProfileRequiredError
} from "@/common/errors"
import { detectCvFileType } from "./file-signature"

const CONTENT_TYPES: Record<CvFileType, string> = {
  PDF: "application/pdf",
  DOCX: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
}
const DOWNLOAD_TTL_SECONDS = 300
const MAX_FILE_NAME_LENGTH = 255

type CvRow = NonNullable<Awaited<ReturnType<CvRepository["findOwned"]>>>

const toCv = (row: CvRow): Cv => ({
  id: row.id,
  originalFileName: row.originalFileName,
  fileType: row.fileType,
  fileSizeBytes: row.fileSizeBytes,
  parseStatus: row.parseStatus,
  parseErrorCode: row.parseErrorCode,
  profile: row.profile,
  createdAt: row.createdAt.toISOString()
})

// Chỉ để hiển thị: bỏ phần đường dẫn, cắt theo ký tự cho khớp char_length của DB
const toDisplayName = (fileName: string) =>
  Array.from(cleanText(fileName.split(/[\\/]/).at(-1) ?? ""))
    .slice(0, MAX_FILE_NAME_LENGTH)
    .join("")

interface CvDependencies {
  repository: CvRepository
  profileRepository: Pick<UserProfileRepository, "findByUserId">
  storage: {
    createDownloadUrl: (key: string, expiresIn: number) => Promise<string>
    upload: (key: string, body: Buffer, contentType: string) => Promise<void>
    remove: (key: string) => Promise<void>
  }
  enqueueParse: (input: CvParseInput) => void
  logError: (message: string, details: object) => void
}

export const createCvService = ({
  repository,
  profileRepository,
  storage,
  enqueueParse,
  logError
}: CvDependencies) => {
  // DB đã xóa nên lỗi storage không được làm request thất bại; thử lại một lần rồi ghi khóa mồ côi
  const removeObject = async (key: string) => {
    try {
      await storage.remove(key).catch(() => storage.remove(key))
    } catch (error) {
      logError("Orphaned CV object", { key, err: error })
    }
  }

  const requireProfile = async (userId: string) => {
    if ((await profileRepository.findByUserId(userId)) === undefined) {
      throw new ProfileRequiredError()
    }
  }

  return {
    async upload(userId: string, fileName: string, buffer: Buffer): Promise<Cv> {
      await requireProfile(userId)

      const fileType = detectCvFileType(fileName, buffer)
      if (fileType === null) throw new CvInvalidTypeError()

      // Khóa do hệ thống sinh, không dùng tên file của người dùng
      const id = randomUUID()
      const storageKey = `users/${userId}/cvs/${id}.${fileType.toLowerCase()}`
      const saved = await repository.create({
        id,
        userId,
        originalFileName: toDisplayName(fileName),
        fileType,
        fileSizeBytes: buffer.length,
        storageKey
      })

      try {
        await storage.upload(storageKey, buffer, CONTENT_TYPES[fileType])
      } catch (error) {
        logError("CV upload to storage failed", { err: error })
        await repository.discard(id)
        throw new BadGatewayError("object storage")
      }

      enqueueParse({ userId, cvId: id, buffer, fileType })
      return toCv(saved)
    },

    async list(userId: string, { cursor, limit = 20 }: CvListQuery) {
      await requireProfile(userId)
      const rows = await repository.listOwned(userId, limit, cursor)
      const nextCursor = rows.length > limit ? (rows[limit - 1]?.cursor ?? null) : null
      const items: CvListItem[] = rows
        .slice(0, limit)
        .map(({ cursor: _cursor, createdAt, ...item }) => ({
          ...item,
          createdAt: createdAt.toISOString()
        }))
      return { items, nextCursor }
    },

    async download(userId: string, cvId: string): Promise<CvDownload> {
      await requireProfile(userId)
      const cv = await repository.findOwned(cvId, userId)
      if (!cv) throw new NotFoundError("CV")
      try {
        const url = await storage.createDownloadUrl(cv.storageKey, DOWNLOAD_TTL_SECONDS)
        return { url, expiresIn: DOWNLOAD_TTL_SECONDS }
      } catch {
        throw new BadGatewayError("object storage")
      }
    },

    async get(userId: string, cvId: string): Promise<Cv> {
      await requireProfile(userId)
      const cv = await repository.findOwned(cvId, userId)
      if (cv === undefined) throw new NotFoundError("CV")
      return toCv(cv)
    },

    async remove(userId: string, cvId: string): Promise<void> {
      await requireProfile(userId)
      const removed = await repository.removeUnused(cvId, userId)
      if (removed === undefined) {
        if ((await repository.findOwned(cvId, userId)) === undefined) {
          throw new NotFoundError("CV")
        }
        throw new ConflictError("CV is used by an unfinished interview")
      }

      await removeObject(removed.storageKey)
    }
  }
}
