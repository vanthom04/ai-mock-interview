import type { FastifyInstance } from "fastify"

import fp from "fastify-plugin"
import sensible from "@fastify/sensible"

export const sensiblePlugin = fp(
  async (app: FastifyInstance) => {
    await app.register(sensible)
  },
  { name: "sensible", fastify: "5.x" }
)
