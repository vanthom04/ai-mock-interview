import { inject, vi } from "vitest"

import "../helpers/test-env"

vi.stubEnv("DATABASE_URL", inject("databaseUrl"))
