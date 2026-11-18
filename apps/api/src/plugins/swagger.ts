import type { FastifyInstance } from "fastify"

import fp from "fastify-plugin"
import swagger from "@fastify/swagger"
import swaggerUi from "@fastify/swagger-ui"

import { env } from "@/config/env"

export const swaggerPlugin = fp(
  async (app: FastifyInstance) => {
    if (!env.SWAGGER_ENABLED) return

    await app.register(swagger, {
      openapi: {
        openapi: "3.1.0",
        info: {
          title: "AI Mock Interview API",
          description: `
## Overview
REST API — **Fastify** + **TypeScript** + **Drizzle ORM** + **Neon** (Postgres, Auth, Object Storage).
 
## Authentication
Đăng nhập qua **Neon Auth** ở phía client, lấy JWT bằng \`authClient.getSession()\` (\`data.session.token\`)
rồi gửi \`Authorization: Bearer <jwt>\`. Token sống 15 phút.
 
## Response format
**Success:** \`{ "data": {...}, "error": null, "meta": { "correlationId": "..." } }\`

**Error:** \`{ "data": null, "error": { "code": "...", "message": "..." }, "meta": { "correlationId": "..." } }\`
          `.trim(),
          version: process.env["npm_package_version"] ?? "0.1.0"
        },
        servers: [
          {
            url:
              env.NODE_ENV === "production"
                ? "https://api.example.com"
                : `http://localhost:${env.PORT}`,
            description: env.NODE_ENV === "production" ? "Production" : "Local"
          }
        ],
        components: {
          securitySchemes: {
            bearerAuth: {
              type: "http",
              scheme: "bearer",
              bearerFormat: "JWT",
              description: "JWT do Neon Auth cấp (EdDSA, 15 phút)"
            }
          }
        },
        security: [{ bearerAuth: [] }]
      }
    })

    await app.register(swaggerUi, {
      routePrefix: "/docs",
      uiConfig: {
        docExpansion: "list",
        deepLinking: true,
        filter: true,
        tryItOutEnabled: true,
        persistAuthorization: true,
        displayRequestDuration: true
      },
      staticCSP: true
    })

    app.log.info(`📄 Swagger UI: http://localhost:${env.PORT}/docs`)
  },
  { name: "swagger", fastify: "5.x" }
)
