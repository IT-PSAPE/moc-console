import { describe, expect, it, vi } from "vitest"
import { databaseConnectionString } from "../../../packages/backend/src/database.js"

describe("Supabase server database connection", () => {
  it("accepts a TLS-protected Supabase connection", () => {
    const url = "postgresql://moc_runtime.project:local-test@aws-0-af-south-1.pooler.supabase.com:5432/postgres?sslmode=verify-full"
    expect(databaseConnectionString(url)).toBe(url)
  })

  it("rejects stale Neon credentials and insecure hosted Supabase settings", () => {
    expect(() => databaseConnectionString("postgresql://moc_runtime@db.neon.tech/postgres?sslmode=require")).toThrow("Use the Supabase")
    expect(() => databaseConnectionString("postgresql://moc_runtime@db.project.supabase.co/postgres")).toThrow("require TLS")
    expect(() => databaseConnectionString("postgresql://moc_runtime@db.project.supabase.co/postgres?sslmode=require&uselibpqcompat=true")).toThrow("verify the server identity")
  })

  it("does not use a legacy production fallback", () => {
    vi.stubEnv("NODE_ENV", "production")
    vi.stubEnv("SUPABASE_DATABASE_URL", undefined)
    vi.stubEnv("DATABASE_URL", "postgresql://test@localhost/moc")
    try {
      expect(() => databaseConnectionString()).toThrow("not configured")
    } finally { vi.unstubAllEnvs() }
  })
})
