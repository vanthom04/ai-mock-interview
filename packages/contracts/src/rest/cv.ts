import { Type, type Static } from "typebox"

import { successEnvelope } from "../common/envelope"
import { CandidateProfileSchema } from "../ai/candidate-profile"
import { CvFileTypeSchema, ParseStatusSchema } from "../enums"

export const CV_MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024

// POST /cvs nhận multipart nên không có body schema. GET và POST trả cùng dạng này.
// profile chỉ có khi parseStatus là READY
export const CvSchema = Type.Object({
  id: Type.String({ format: "uuid" }),
  originalFileName: Type.String({ maxLength: 255 }),
  fileType: CvFileTypeSchema,
  fileSizeBytes: Type.Integer({ minimum: 1, maximum: CV_MAX_FILE_SIZE_BYTES }),
  parseStatus: ParseStatusSchema,
  parseErrorCode: Type.Union([Type.String(), Type.Null()]),
  profile: Type.Union([CandidateProfileSchema, Type.Null()]),
  createdAt: Type.String({ format: "date-time" })
})
export type Cv = Static<typeof CvSchema>

export const CvResponseSchema = successEnvelope(CvSchema)

// GET, DELETE /cvs/:cvId (DELETE trả 204, không có body)
export const CvParamsSchema = Type.Object({ cvId: Type.String({ format: "uuid" }) })
export type CvParams = Static<typeof CvParamsSchema>

export const CvListQuerySchema = Type.Object({
  limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 50, default: 20 })),
  cursor: Type.Optional(
    Type.String({
      pattern: "^[0-9]{16}_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"
    })
  )
})
export type CvListQuery = Static<typeof CvListQuerySchema>
export const CvListItemSchema = Type.Omit(CvSchema, ["profile"])
export type CvListItem = Static<typeof CvListItemSchema>
export const CvListResponseSchema = successEnvelope(Type.Array(CvListItemSchema))

export const CvDownloadSchema = Type.Object({
  url: Type.String({ format: "uri" }),
  expiresIn: Type.Integer({ minimum: 1 })
})
export type CvDownload = Static<typeof CvDownloadSchema>
export const CvDownloadResponseSchema = successEnvelope(CvDownloadSchema)
