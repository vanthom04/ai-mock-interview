import { randomInt, randomUUID } from "node:crypto"
import { tmpdir } from "node:os"
import path from "node:path"

import { config } from "dotenv"
import { drizzle } from "drizzle-orm/postgres-js"
import { migrate } from "drizzle-orm/postgres-js/migrator"
import postgres from "postgres"
import type { TestProject } from "vitest/node"

declare module "vitest" {
  interface ProvidedContext {
    databaseUrl: string
  }
}

async function startLocalDatabase() {
  const { default: EmbeddedPostgres } = await import("embedded-postgres")
  const password = randomUUID()
  const port = randomInt(49152, 65536)
  const server = new EmbeddedPostgres({
    databaseDir: path.join(tmpdir(), `interview-test-${randomUUID()}`),
    port,
    password,
    persistent: false,
    postgresFlags: ["-h", "127.0.0.1"],
    initdbFlags: ["--no-locale", "--encoding=UTF8"],
    onLog: () => undefined
  })
  try {
    await server.initialise()
    await server.start()
  } catch (error) {
    await server.stop()
    throw error
  }
  return {
    url: new URL(`postgresql://postgres:${password}@127.0.0.1:${port}/postgres`),
    cleanup: () => server.stop()
  }
}

async function createDatabase(connection: string) {
  const url = new URL(connection)
  if (!["postgres:", "postgresql:"].includes(url.protocol)) {
    throw new Error("TEST_DATABASE_URL phải là URL PostgreSQL")
  }
  if (url.hostname.endsWith(".neon.tech")) {
    // Dùng endpoint trực tiếp cho DDL và chỉ giữ tham số kết nối cần thiết.
    url.hostname = url.hostname.replace(/-pooler\./, ".")
    const binding = url.searchParams.get("channel_binding")
    url.search = "?sslmode=verify-full"
    if (binding) url.searchParams.set("channel_binding", binding)
  } else if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) || url.search) {
    throw new Error("TEST_DATABASE_URL chỉ hỗ trợ PostgreSQL cục bộ hoặc branch test của Neon")
  }

  const admin = postgres(url.href, { max: 1 })
  const name = `interview_test_${randomUUID().replaceAll("-", "")}`
  try {
    await admin`CREATE DATABASE ${admin(name)} TEMPLATE template0`
  } catch (error) {
    await admin.end()
    throw error
  }

  const cleanup = async () => {
    try {
      await admin`DROP DATABASE ${admin(name)} WITH (FORCE)`
    } finally {
      await admin.end()
    }
  }

  url.pathname = `/${name}`
  return { url, cleanup }
}

export default async function setup(project: TestProject) {
  const connection = (
    process.env["TEST_DATABASE_URL"] ??
    config({ quiet: true, processEnv: {} }).parsed?.["TEST_DATABASE_URL"]
  )?.trim()
  const { url, cleanup } = connection ? await createDatabase(connection) : await startLocalDatabase()
  try {
    const sql = postgres(url.href, { max: 1 })
    try {
      await sql`CREATE SCHEMA neon_auth`
      await sql`CREATE TABLE neon_auth."user" (id uuid PRIMARY KEY)`
      await migrate(drizzle(sql), { migrationsFolder: "./src/db/migrations" })
    } finally {
      await sql.end()
    }
    project.provide("databaseUrl", url.href)
    return cleanup
  } catch (error) {
    await cleanup()
    throw error
  }
}
