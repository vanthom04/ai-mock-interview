import type { FastifyInstance } from "fastify"

import { buildApp } from "@/app"
import { testKeyResolver } from "./jwt"

let app: FastifyInstance | null = null

/** Khởi tạo một lần, dùng lại trong cùng tệp test. */
export const getTestApp = async (): Promise<FastifyInstance> => {
  if (app !== null) return app
  app = await buildApp({ authKeyResolver: testKeyResolver })
  await app.ready()
  return app
}

export const closeTestApp = async (): Promise<void> => {
  if (app !== null) {
    await app.close()
    app = null
  }
}

export const bearer = (token: string) => ({ authorization: `Bearer ${token}` })
