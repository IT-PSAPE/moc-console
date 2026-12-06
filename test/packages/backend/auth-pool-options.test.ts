import type { Client } from "pg"
import { describe, expect, test, vi } from "vitest"
import { authPoolOptions } from "../../../packages/backend/src/auth/pool-options"

describe("MoC Auth PostgreSQL pooling", () => {
  test("uses the shared transaction pool and validates the role's default schema", async () => {
    const pool = authPoolOptions("postgresql://auth:fixture@aws-1-eu-central-1.pooler.supabase.com:5432/postgres?sslmode=verify-full")
    expect(new URL(pool.connectionString!).port).toBe("6543")
    expect(pool.ssl).toMatchObject({ rejectUnauthorized: true })
    const query = vi.fn().mockResolvedValue({rows:[{schema:"moc_auth"}]})
    await pool.onConnect!({query} as unknown as Client)
    expect(query).toHaveBeenCalledExactlyOnceWith("SELECT current_schema() AS schema")
    query.mockResolvedValue({rows:[{schema:"public"}]})
    await expect(pool.onConnect!({query} as unknown as Client)).rejects.toThrow("must default to moc_auth")
  })
  test("keeps a dedicated session setup on direct local connections", async () => {
    const pool = authPoolOptions("postgresql://auth:fixture@localhost:5447/postgres")
    expect(new URL(pool.connectionString!).port).toBe("5447")
    const query = vi.fn().mockResolvedValue({})
    await pool.onConnect!({query} as unknown as Client)
    expect(query).toHaveBeenCalledExactlyOnceWith("SET search_path TO moc_auth, public")
  })
})
