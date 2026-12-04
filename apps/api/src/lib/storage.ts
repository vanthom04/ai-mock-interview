import { getSignedUrl } from "@aws-sdk/s3-request-presigner"
import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
  DeleteObjectCommand
} from "@aws-sdk/client-s3"

import { env } from "@/config/env"

const s3 = new S3Client({
  region: env.AWS_REGION,
  endpoint: env.AWS_ENDPOINT_URL_S3,
  credentials: {
    accessKeyId: env.AWS_ACCESS_KEY_ID,
    secretAccessKey: env.AWS_SECRET_ACCESS_KEY
  },
  // Neon chỉ hỗ trợ path-style (không có virtual-hosted-style)
  forcePathStyle: true,
  // Không nhúng checksum rỗng vào presigned PUT, nếu không upload có nội dung sẽ bị từ chối
  requestChecksumCalculation: "WHEN_REQUIRED"
})

const Bucket = env.STORAGE_BUCKET

export const storage = {
  /** Presigned PUT: client phải gửi đúng `Content-Type` đã ký. */
  createUploadUrl(key: string, contentType: string): Promise<string> {
    return getSignedUrl(s3, new PutObjectCommand({ Bucket, Key: key, ContentType: contentType }), {
      expiresIn: env.STORAGE_URL_EXPIRES_SECONDS
    })
  },

  /** Tạo URL download có thời hạn để client truy cập file từ S3. */
  createDownloadUrl(key: string): Promise<string> {
    return getSignedUrl(s3, new GetObjectCommand({ Bucket, Key: key }), {
      expiresIn: env.STORAGE_URL_EXPIRES_SECONDS
    })
  },

  /** Upload từ server, trình duyệt không ghi trực tiếp vào bucket. */
  async upload(key: string, body: Buffer, contentType: string): Promise<void> {
    await s3.send(new PutObjectCommand({ Bucket, Key: key, Body: body, ContentType: contentType }))
  },

  /** Xóa object trên S3 theo key đã cung cấp. */
  async remove(key: string): Promise<void> {
    await s3.send(new DeleteObjectCommand({ Bucket, Key: key }))
  }
}
