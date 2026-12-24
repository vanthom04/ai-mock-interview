import path from "node:path"

import { defineConfig } from "vitest/config"

export default defineConfig(({ mode }) => ({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src")
    }
  },
  test: {
    globals: true,
    environment: "node",

    pool: "threads",
    maxWorkers: 4,
    testTimeout: 10_000,
    hookTimeout: 30_000,

    globalSetup: mode === "db" ? ["tests/db/database.ts"] : [],
    setupFiles: [mode === "db" ? "tests/db/setup.ts" : "tests/helpers/setup.ts"],
    include: mode === "db" ? ["tests/db/**/*.test.ts"] : ["tests/**/*.test.ts", "src/**/*.test.ts"],
    exclude: mode === "db" ? [] : ["node_modules", "dist", "tests/db/**"],

    coverage: {
      provider: "v8",
      reporter: ["text", "lcov", "html"],
      reportsDirectory: "./coverage",
      include: ["src/**/*.ts"],
      exclude: [
        "src/**/*.test.ts",
        "src/**/*.spec.ts",
        "src/main.ts",
        "src/config/env.ts",
        "src/db/seed.ts",
        "src/db/migrations/**"
      ],
      thresholds: { lines: 70, functions: 70, branches: 60 }
    }
  }
}))
