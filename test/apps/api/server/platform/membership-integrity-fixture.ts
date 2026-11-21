import { randomUUID } from "node:crypto"
import type { Pool, PoolClient } from "pg"
import { expect } from "vitest"

export type ActorTransaction = { client: PoolClient; pid: number }

export async function createMembershipFixture(pool: Pick<Pool, "query">, count = 3): Promise<{ workspaceId: string; users: string[] }> {
  const workspaceId = randomUUID()
  const users = Array.from({ length: count }, () => randomUUID())
  await pool.query("INSERT INTO public.workspaces (id,name,slug) VALUES ($1,$2,$2)", [workspaceId, `membership-${workspaceId}`])
  for (const userId of users) {
    await pool.query('INSERT INTO moc_auth."user" (id,name,email) VALUES ($1,\'Member tester\',$2)', [userId, `${userId}@example.test`])
    await pool.query("INSERT INTO public.users (id,name,surname,email) VALUES ($1,'Member','Tester',$2)", [userId, `${userId}@example.test`])
    await pool.query("INSERT INTO public.workspace_users (workspace_id,user_id,role_id) SELECT $1,$2,id FROM public.roles WHERE name='admin'", [workspaceId, userId])
  }
  return { workspaceId, users }
}

export async function beginActor(pool: Pool, userId: string, workspaceId: string, role: "moc_app" | "moc_worker" = "moc_app"): Promise<ActorTransaction> {
  const client = await pool.connect()
  try {
    await client.query("BEGIN")
    await client.query(`SET LOCAL ROLE ${role}`)
    const result = await client.query<{ pid: number }>("SELECT pg_backend_pid() AS pid, set_config('moc.user_id',$1,true), set_config('moc.workspace_id',$2,true), set_config('lock_timeout','5s',true)", [userId, workspaceId])
    return { client, pid: result.rows[0].pid }
  } catch (error) {
    await client.query("ROLLBACK")
    client.release()
    throw error
  }
}

export async function closeActor(actor: ActorTransaction): Promise<void> {
  await actor.client.query("ROLLBACK")
  actor.client.release()
}

export async function waitForBlocked(pool: Pool, blocked: ActorTransaction, blocker: ActorTransaction): Promise<void> {
  await expect.poll(async () => {
    const result = await pool.query<{ blocked: boolean }>("SELECT $2::integer = ANY(pg_blocking_pids($1)) AS blocked", [blocked.pid, blocker.pid])
    return result.rows[0].blocked
  }, { timeout: 3000, interval: 10 }).toBe(true)
}
