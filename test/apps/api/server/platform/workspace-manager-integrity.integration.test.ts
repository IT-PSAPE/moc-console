import { Pool } from "pg"
import { afterAll, describe, expect, test } from "vitest"
import { operations } from "../../../../../apps/api/server/platform/users"
import { beginActor, closeActor, createMembershipFixture, waitForBlocked } from "./membership-integrity-fixture"

const databaseUrl = process.env.MOC_TEST_DATABASE_URL
const suite = databaseUrl ? describe : describe.skip
const pool = databaseUrl ? new Pool({ connectionString: databaseUrl }) : null
if (databaseUrl) process.env.DATABASE_URL = databaseUrl

async function viewerRole(): Promise<string> {
  const result = await pool!.query<{ id: string }>("SELECT id FROM public.roles WHERE name='viewer'")
  return result.rows[0].id
}

async function managerCount(workspaceId: string): Promise<number> {
  const result = await pool!.query<{ count: number }>("SELECT count(*)::int AS count FROM public.workspace_users m JOIN public.roles r ON r.id=m.role_id WHERE m.workspace_id=$1 AND r.can_manage_roles", [workspaceId])
  return result.rows[0].count
}

suite("last workspace manager integrity in disposable PostgreSQL", () => {
  afterAll(async () => { await pool?.end() })

  test("deleting a workspace cascades to its last manager membership", async () => {
    const { workspaceId } = await createMembershipFixture(pool!, 1)
    const result = await pool!.query("DELETE FROM public.workspaces WHERE id=$1", [workspaceId])
    expect(result.rowCount).toBe(1)
    expect(await managerCount(workspaceId)).toBe(0)
  })

  test("concurrent role RPC self-demotions keep a manager", async () => {
    const { workspaceId, users } = await createMembershipFixture(pool!, 2)
    const roleId = await viewerRole()
    const first = await beginActor(pool!, users[0], workspaceId)
    const second = await beginActor(pool!, users[1], workspaceId)
    try {
      await operations.assignRole.run({ db: first.client, userId: users[0], workspaceId }, { userId: users[0], roleId })
      const pending = Promise.allSettled([operations.assignRole.run({ db: second.client, userId: users[1], workspaceId }, { userId: users[1], roleId })])
      await waitForBlocked(pool!, second, first)
      await first.client.query("COMMIT")
      expect(await pending).toMatchObject([{ status: "rejected", reason: { message: "A workspace must retain at least one role manager" } }])
      await second.client.query("ROLLBACK")
      expect(await managerCount(workspaceId)).toBe(1)
    } finally {
      await closeActor(first)
      await closeActor(second)
    }
  })

  test.each(["DELETE", "UPDATE"])("direct worker %s entry points share the invariant lock", async mutation => {
    const { workspaceId, users } = await createMembershipFixture(pool!, 2)
    const first = await beginActor(pool!, users[0], workspaceId, "moc_worker")
    const second = await beginActor(pool!, users[1], workspaceId, "moc_worker")
    const roleId = await viewerRole()
    const sql = mutation === "DELETE" ? "DELETE FROM public.workspace_users WHERE workspace_id=$1 AND user_id=$2" : "UPDATE public.workspace_users SET role_id=$3 WHERE workspace_id=$1 AND user_id=$2"
    try {
      await first.client.query(sql, mutation === "DELETE" ? [workspaceId, users[0]] : [workspaceId, users[0], roleId])
      const pending = Promise.allSettled([second.client.query(sql, mutation === "DELETE" ? [workspaceId, users[1]] : [workspaceId, users[1], roleId])])
      await waitForBlocked(pool!, second, first)
      await first.client.query("COMMIT")
      expect(await pending).toMatchObject([{ status: "rejected", reason: { message: "A workspace must retain at least one role manager" } }])
      await second.client.query("ROLLBACK")
      expect(await managerCount(workspaceId)).toBe(1)
    } finally {
      await closeActor(first)
      await closeActor(second)
    }
  })

  test("role RPC rechecks the waiting actor's permission after another manager demotes them", async () => {
    const { workspaceId, users } = await createMembershipFixture(pool!, 3)
    const roleId = await viewerRole()
    const first = await beginActor(pool!, users[0], workspaceId)
    const second = await beginActor(pool!, users[1], workspaceId)
    try {
      await operations.assignRole.run({ db: first.client, userId: users[0], workspaceId }, { userId: users[1], roleId })
      const pending = Promise.allSettled([operations.assignRole.run({ db: second.client, userId: users[1], workspaceId }, { userId: users[2], roleId })])
      await waitForBlocked(pool!, second, first)
      await first.client.query("COMMIT")
      expect(await pending).toMatchObject([{ status: "rejected", reason: { code: "42501" } }])
      await second.client.query("ROLLBACK")
      expect(await managerCount(workspaceId)).toBe(2)
    } finally {
      await closeActor(first)
      await closeActor(second)
    }
  })
})
