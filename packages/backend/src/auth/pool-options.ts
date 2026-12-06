import type { PoolConfig } from "pg"
import { databasePoolOptions } from "../database.js"

export function authPoolOptions(connectionString: string): PoolConfig {
  const target = new URL(connectionString)
  const sharedPooler = target.hostname.endsWith(".pooler.supabase.com")
  if (sharedPooler) target.port = "6543"
  return {
    ...databasePoolOptions(target.toString()),
    onConnect: async (client) => {
      if (!sharedPooler) {
        await client.query("SET search_path TO moc_auth, public")
        return
      }
      // Supavisor may swap physical connections between transactions.
      // The default must come from ALTER ROLE, not session SET.
      const mode = await client.query<{ schema: string }>("SELECT current_schema() AS schema")
      if (mode.rows[0]?.schema !== "moc_auth") throw new Error("The Auth database role must default to moc_auth")
    },
    max: sharedPooler ? 2 : 4,
    idleTimeoutMillis: sharedPooler ? 5_000 : 20_000,
    connectionTimeoutMillis: 5_000,
    application_name: "moc-auth",
    allowExitOnIdle: true,
  }
}
