import { randomUUID } from "node:crypto"
import { Pool } from "pg"
import { afterAll, beforeAll, describe, expect, test } from "vitest"
import { withActor } from "@moc/backend/database"
import { operations as checklists } from "../../../../../apps/api/server/platform/checklists"
import { operations as users } from "../../../../../apps/api/server/platform/users"
import type { PlatformOperation } from "../../../../../apps/api/server/platform/context"
import { beginActor, closeActor, createMembershipFixture, waitForBlocked } from "./membership-integrity-fixture"

const databaseUrl = process.env.MOC_TEST_DATABASE_URL
const suite = databaseUrl ? describe : describe.skip
const pool = databaseUrl ? new Pool({ connectionString: databaseUrl }) : null

suite("checklist roster in disposable PostgreSQL", () => {
  let workspaceId: string
  let memberIds: string[]
  let checklistId: string
  let itemId: string
  let deleteOnlyRoleId: string

  beforeAll(async () => {
    if (!pool) return
    process.env.DATABASE_URL = databaseUrl
    const fixture = await createMembershipFixture(pool, 3)
    workspaceId = fixture.workspaceId
    memberIds = fixture.users
    checklistId = randomUUID()
    itemId = randomUUID()
    deleteOnlyRoleId = randomUUID()
    await pool.query("INSERT INTO public.checklists (id,workspace_id,name,description) VALUES ($1,$2,'Roster','')", [checklistId, workspaceId])
    await pool.query("INSERT INTO public.checklist_items (id,checklist_id,label,sort_order) VALUES ($1,$2,'Unlock',1)", [itemId, checklistId])
    await pool.query("INSERT INTO public.roles (id,name,can_read,can_create,can_delete) VALUES ($1,$2,true,true,true)", [deleteOnlyRoleId, `checklist-delete-${deleteOnlyRoleId}`])
    await pool.query("UPDATE public.workspace_users SET role_id=$3 WHERE workspace_id=$1 AND user_id=$2", [workspaceId, memberIds[0], deleteOnlyRoleId])
  })

  afterAll(async () => {
    if (!pool) return
    await pool.query("DELETE FROM public.workspaces WHERE id=$1", [workspaceId])
    await pool.query('DELETE FROM moc_auth."user" WHERE id=ANY($1::uuid[])', [memberIds])
    await pool.query("DELETE FROM public.roles WHERE id=$1", [deleteOnlyRoleId])
    await pool.end()
  })

  async function invoke<T>(operation: PlatformOperation, input: unknown): Promise<T> {
    const actorId = memberIds[0]
    return withActor({ userId: actorId, workspaceId, role: "moc_app" }, async db => operation.run({ db, userId: actorId, workspaceId }, input) as Promise<T>)
  }

  test("assignment adds to roster, guarded removal and atomic clear work for delete-only roles", async () => {
    expect(await invoke<boolean>(checklists.addAssignee, { itemId, userId: memberIds[1] })).toBe(true)
    let listing = await invoke<{ members: Array<{ id: string }>; items: Record<string, Array<{ id: string }>> }>(users.checklistAssignees, { checklistId })
    expect(listing.members.map(user => user.id)).toEqual([memberIds[1]])
    expect(listing.items[itemId]?.map(user => user.id)).toEqual([memberIds[1]])
    expect((await pool!.query("SELECT event_type FROM public.item_activity WHERE item_kind='checklist' AND item_id=$1 AND event_type='member_added'", [checklistId])).rows).toHaveLength(1)

    await expect(invoke(checklists.removeMember, { checklistId, userId: memberIds[1] })).rejects.toThrow("Remove this member's item assignments first")
    await expect(invoke(checklists.addAssignee, { itemId: randomUUID(), userId: memberIds[1] })).rejects.toThrow("Checklist item not found")
    await expect(invoke(checklists.addMember, { checklistId, userId: randomUUID() })).rejects.toThrow("User is not a workspace member")

    expect(await invoke<string[]>(checklists.clearAssignments, { checklistId })).toEqual([memberIds[1]])
    listing = await invoke(users.checklistAssignees, { checklistId })
    expect(listing.members.map(user => user.id)).toEqual([memberIds[1]])
    expect(listing.items).toEqual({})
    await invoke(checklists.removeMember, { checklistId, userId: memberIds[1] })
    expect((await invoke(users.checklistAssignees, { checklistId })).members).toEqual([])
    expect((await pool!.query("SELECT event_type FROM public.item_activity WHERE item_kind='checklist' AND item_id=$1 AND event_type='member_removed'", [checklistId])).rows).toHaveLength(1)

    await invoke(checklists.addMember, { checklistId, userId: memberIds[2] })
    await pool!.query("DELETE FROM public.workspace_users WHERE workspace_id=$1 AND user_id=$2", [workspaceId, memberIds[2]])
    expect((await invoke(users.checklistAssignees, { checklistId })).members).toEqual([])
  })

  test("a concurrent reset waits for an in-flight assignment and keeps its roster entry", async () => {
    const userId = memberIds[0]
    const first = await beginActor(pool!, userId, workspaceId)
    const second = await beginActor(pool!, userId, workspaceId)
    try {
      await checklists.addAssignee.run({ db: first.client, userId, workspaceId }, { itemId, userId })
      const pending = Promise.allSettled([checklists.clearAssignments.run({ db: second.client, userId, workspaceId }, { checklistId })])
      await waitForBlocked(pool!, second, first)
      await first.client.query("COMMIT")
      expect(await pending).toEqual([{ status: "fulfilled", value: [userId] }])
      await second.client.query("COMMIT")
    } finally {
      await closeActor(first)
      await closeActor(second)
    }
    const listing = await invoke<{ members: Array<{ id: string }>; items: Record<string, unknown> }>(users.checklistAssignees, { checklistId })
    expect(listing.items).toEqual({})
    expect(listing.members.map(member => member.id)).toEqual([userId])
  })
})
