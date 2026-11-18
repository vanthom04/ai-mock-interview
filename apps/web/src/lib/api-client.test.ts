import { afterEach, describe, expect, it, vi } from "vitest"

import { fetchHealthz } from "@/lib/api-client"

const mockFetch = (response: Response) => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response))
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("fetchHealthz", () => {
  it("trả về body khi đúng contract", async () => {
    const body = {
      data: { status: "ok", database: "up" },
      error: null,
      meta: { correlationId: "req-1" }
    }
    mockFetch(Response.json(body))

    await expect(fetchHealthz()).resolves.toEqual(body)
  })

  it("báo lỗi khi HTTP không thành công", async () => {
    mockFetch(new Response(null, { status: 500, statusText: "Server Error" }))

    await expect(fetchHealthz()).rejects.toThrow("500")
  })

  it("báo lỗi khi body sai contract", async () => {
    mockFetch(Response.json({ status: "ok" }))

    await expect(fetchHealthz()).rejects.toThrow("contract")
  })
})
