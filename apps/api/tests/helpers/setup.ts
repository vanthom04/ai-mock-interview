import { vi } from "vitest"

import "./test-env"

// Không mở kết nối DB thật trong test; từng test đổi kết quả bằng vi.mocked(pingDatabase)
vi.mock("@/db/client", () => ({
  db: { insert: () => ({ values: vi.fn().mockResolvedValue(undefined) }) },
  pingDatabase: vi.fn().mockResolvedValue(true),
  closeDatabase: vi.fn().mockResolvedValue(undefined)
}))
