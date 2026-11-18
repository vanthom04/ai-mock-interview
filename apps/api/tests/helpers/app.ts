import type { FastifyInstance } from "fastify"

import { buildApp } from "@/app"
import { testKeyResolver } from "./jwt"

let app: FastifyInstance | null = null

/** Build một lần, dùng lại trong cùng test file. DB đã được mock trong tests/helpers/setup.ts. */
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
