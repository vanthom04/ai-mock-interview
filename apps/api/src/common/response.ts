import type { FastifyReply, FastifyRequest } from "fastify"
import type { ErrorCode, ErrorEnvelope, Meta } from "@mock-interview/contracts"

export type PageMeta = Omit<Meta, "correlationId">

/** Envelope thành công theo contract: `{ data, error: null, meta }`. */
export const successBody = <T>(request: FastifyRequest, data: T, meta?: PageMeta) => {
  return { data, error: null, meta: { correlationId: request.id, ...meta } }
}

/** Envelope lỗi theo contract: `{ data: null, error, meta }`. */
export const errorBody = (
  request: FastifyRequest,
  code: ErrorCode,
  message: string,
  details?: unknown
): ErrorEnvelope => {
  return {
    data: null,
    error: { code, message, ...(details !== undefined && { details }) },
    meta: { correlationId: request.id }
  }
}

export const ok = <T>(reply: FastifyReply, data: T, meta?: PageMeta) => {
  return reply.code(200).send(successBody(reply.request, data, meta))
}

export const created = <T>(reply: FastifyReply, data: T) => {
  return reply.code(201).send(successBody(reply.request, data))
}

export const noContent = (reply: FastifyReply) => {
  return reply.code(204).send()
}

export const paginated = <T>(
  reply: FastifyReply,
  data: T[],
  opts: { total: number; page: number; limit: number }
) => {
  return ok(reply, data, {
    total: opts.total,
    page: opts.page,
    limit: opts.limit,
    totalPages: Math.ceil(opts.total / opts.limit)
  })
}

export const cursorPaginated = <T>(
  reply: FastifyReply,
  data: T[],
  nextCursor: string | null,
  total?: number
) => {
  const meta: PageMeta = {
    nextCursor,
    ...(total !== undefined ? { total } : {})
  }
  return ok(reply, data, meta)
}

type Without<T, K extends keyof T> = Omit<T, K>

export const omitFields = <T extends object, K extends keyof T>(
  obj: T,
  keys: K[]
): Without<T, K> => {
  const result = { ...obj }
  for (const key of keys) delete result[key]
  return result
}

export const pickFields = <T extends object, K extends keyof T>(obj: T, keys: K[]): Pick<T, K> => {
  const result = {} as Pick<T, K>
  for (const key of keys) result[key] = obj[key]
  return result
}
