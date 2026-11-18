import type { JWTVerifyGetKey } from "jose"
import type { TypeBoxTypeProvider } from "@fastify/type-provider-typebox"
import type { FastifyInstance, FastifyError } from "fastify"
import {
  HealthzResponseSchema,
  type ErrorCode,
  type HealthzResponse
} from "@mock-interview/contracts"

import cors from "@fastify/cors"
import helmet from "@fastify/helmet"
import rateLimit from "@fastify/rate-limit"

import { randomUUID } from "node:crypto"
import Fastify, { LogController } from "fastify"

import { env } from "@/config/env"
import { pingDatabase } from "@/db/client"
import { authPlugin } from "@/plugins/auth"
import { swaggerPlugin } from "@/plugins/swagger"
import { sensiblePlugin } from "@/plugins/sensible"
import { isAppError, TooManyRequestsError } from "@/common/errors"
import { errorBody, ok, successBody } from "@/common/response"

// Mã lỗi cho các status 4xx có nghĩa riêng; status 4xx khác quy về BAD_REQUEST
const CLIENT_ERROR_CODES: Partial<Record<number, ErrorCode>> = {
  401: "UNAUTHORIZED",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
  405: "METHOD_NOT_ALLOWED",
  409: "CONFLICT",
  410: "GONE",
  429: "TOO_MANY_REQUESTS"
}

export interface BuildAppOptions {
  /** Ghi đè nguồn public key để verify JWT (dùng trong test). Mặc định: JWKS của Neon Auth. */
  authKeyResolver?: JWTVerifyGetKey
}

export const buildApp = async (options: BuildAppOptions = {}): Promise<FastifyInstance> => {
  const app = Fastify({
    logger: {
      level: env.LOG_LEVEL,
      ...(env.NODE_ENV === "development"
        ? {
            transport: {
              target: "pino-pretty",
              options: { colorize: true, translateTime: "HH:MM:ss", ignore: "pid,hostname" }
            }
          }
        : {
            formatters: { level: (label: string) => ({ level: label }) },
            timestamp: () => `,"time":"${new Date().toISOString()}"`
          }),
      redact: [
        "req.headers.authorization",
        "req.headers.cookie",
        "req.body.password",
        "req.body.token",
        "*.secret"
      ]
    },
    trustProxy: true,
    logController: new LogController({
      requestIdLogLabel: "requestId"
    }),
    requestIdHeader: "x-request-id",
    genReqId: () => randomUUID(),
    routerOptions: { ignoreTrailingSlash: true },
    ajv: {
      customOptions: { removeAdditional: "all", coerceTypes: "array", allErrors: true }
    }
  }).withTypeProvider<TypeBoxTypeProvider>()

  // ========== PLUGINS ==========

  await app.register(swaggerPlugin)

  await app.register(helmet, {
    contentSecurityPolicy: env.NODE_ENV === "production",
    crossOriginEmbedderPolicy: false
  })

  await app.register(cors, {
    origin: env.CORS_ORIGIN,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Request-ID"],
    exposedHeaders: ["X-Request-ID"],
    maxAge: 86400
  })

  await app.register(rateLimit, {
    global: false,
    max: env.RATE_LIMIT_MAX,
    timeWindow: env.RATE_LIMIT_WINDOW,
    keyGenerator: (request) => request.ip,
    errorResponseBuilder: (_request, context) => {
      return new TooManyRequestsError(
        `Rate limit exceeded. Retry after ${Math.ceil(context.ttl / 1000)}s`
      )
    }
  })

  await app.register(sensiblePlugin)

  // authPlugin: verify JWT của Neon Auth + decorate authenticate
  await app.register(
    authPlugin,
    options.authKeyResolver !== undefined ? { keyResolver: options.authKeyResolver } : {}
  )

  // ========== ERROR HANDLER ==========

  app.setErrorHandler((error: FastifyError, request, reply) => {
    if (isAppError(error)) {
      return reply
        .code(error.statusCode)
        .send(errorBody(request, error.code, error.message, error.details))
    }

    if (error.validation) {
      return reply
        .code(422)
        .send(errorBody(request, "VALIDATION_ERROR", "Request Validation Failed", error.validation))
    }

    // Lỗi 4xx do Fastify/plugin ném (JSON hỏng, sai content-type, body quá lớn...) giữ nguyên mã HTTP
    if (error.statusCode !== undefined && error.statusCode < 500) {
      return reply
        .code(error.statusCode)
        .send(
          errorBody(request, CLIENT_ERROR_CODES[error.statusCode] ?? "BAD_REQUEST", error.message)
        )
    }

    request.log.error({ err: error }, "Unhandled Error")
    const isDev = env.NODE_ENV === "development"
    return reply
      .code(500)
      .send(
        errorBody(
          request,
          "INTERNAL_ERROR",
          isDev ? error.message : "Internal Server Error",
          isDev ? error.stack : undefined
        )
      )
  })

  app.setNotFoundHandler((request, reply) =>
    reply
      .code(404)
      .send(errorBody(request, "NOT_FOUND", `Route ${request.method} ${request.url} not found`))
  )

  // ========== ROUTES ==========

  // Route công khai (security: []) — nằm riêng để không dính hook authenticate
  await app.register(
    async (publicApi) => {
      publicApi.get(
        "/healthz",
        {
          schema: {
            tags: ["Healthz"],
            summary: "Kiểm tra API và kết nối database",
            security: [],
            response: { 200: HealthzResponseSchema }
          },
          config: { rateLimit: { max: 1000, timeWindow: "1 minute" } }
        },
        async (request) => {
          const databaseUp = await pingDatabase()
          const data: HealthzResponse["data"] = databaseUp
            ? { status: "ok", database: "up" }
            : { status: "degraded", database: "down" }

          return successBody(request, data)
        }
      )
    },
    { prefix: "/api/v1" }
  )

  // Feature routes
  await app.register(
    async (protectedApi) => {
      protectedApi.addHook("onRequest", protectedApi.rateLimit())
      protectedApi.addHook("onRequest", protectedApi.authenticate)

      protectedApi.get(
        "/users/me",
        {
          schema: {
            tags: ["Users"],
            summary: "Lấy thông tin tài khoản hiện tại",
            security: [{ bearerAuth: [] }]
          }
        },
        async (request, reply) => ok(reply, request.user)
      )
    },
    { prefix: "/api/v1" }
  )

  return app
}
