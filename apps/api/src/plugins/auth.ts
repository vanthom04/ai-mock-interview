import fp from "fastify-plugin"
import type { FastifyReply, FastifyRequest } from "fastify"
import { createRemoteJWKSet, errors, jwtVerify, type JWTPayload, type JWTVerifyGetKey } from "jose"

import { env } from "@/config/env"
import { UnauthorizedError } from "@/common/errors"

// =============================================================================
// Neon Auth (Managed Better Auth) chạy ngoài Fastify. Client đăng nhập trực tiếp
// với Neon Auth, lấy JWT (EdDSA, sống 15 phút) rồi gửi lên đây dạng Bearer.
// Plugin này chỉ verify chữ ký qua JWKS — không giữ session, không mount route auth.
// =============================================================================

export interface AuthUser {
  id: string
  email: string
  name: string
  emailVerified: boolean
}

export interface AuthPluginOptions {
  /** Ghi đè nơi lấy public key (dùng trong test với JWKS cục bộ). */
  keyResolver?: JWTVerifyGetKey
}

declare module "fastify" {
  interface FastifyInstance {
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>
  }

  interface FastifyRequest {
    /** Chỉ có giá trị sau khi `authenticate` chạy. */
    user: AuthUser
  }
}

const toAuthUser = (payload: JWTPayload): AuthUser => {
  const { sub, name, email, emailVerified } = payload
  if (typeof sub !== "string" || sub.length === 0) {
    throw new UnauthorizedError("Invalid token")
  }

  return {
    id: sub,
    email: typeof email === "string" ? email : "",
    name: typeof name === "string" ? name : "",
    emailVerified: emailVerified === true
  }
}

export const authPlugin = fp<AuthPluginOptions>(
  async (app, otps) => {
    const authUrl = env.NEON_AUTH_URL.replace(/\/+$/, "")
    const origin = new URL(authUrl).origin
    const keyResolver =
      otps.keyResolver ?? createRemoteJWKSet(new URL(`${authUrl}/.well-known/jwks.json`))

    app.decorateRequest("user")

    app.decorate("authenticate", async (request: FastifyRequest): Promise<void> => {
      const header = request.headers.authorization
      if (header?.startsWith("Bearer ") !== true) {
        throw new UnauthorizedError("Missing bearer token")
      }

      try {
        const { payload } = await jwtVerify(header.slice("Bearer ".length), keyResolver, {
          algorithms: ["EdDSA"],
          issuer: origin,
          audience: origin
        })
        request.user = toAuthUser(payload)
      } catch (err) {
        if (err instanceof UnauthorizedError) throw err
        throw new UnauthorizedError(
          err instanceof errors.JWTExpired ? "Token has expired" : "Invalid token"
        )
      }
    })
  },
  { name: "auth", fastify: "5.x" }
)
