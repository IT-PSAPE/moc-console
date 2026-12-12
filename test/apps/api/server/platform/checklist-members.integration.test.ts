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
  let updateDeleteRoleId: string
  let updateOnlyRoleId: string

  beforeAll(async () => {
    if (!pool) return
    process.env.DATABASE_URL = databaseUrl
    const fixture = await createMembershipFixture(pool, 3)
    workspaceId = fixture.workspaceId
    memberIds = fixture.users
    checklistId = randomUUID()
    itemId = randomUUID()
    deleteOnlyRoleId = randomUUID()
    updateDeleteRoleId = randomUUID()
    updateOnlyRoleId = randomUUID()
    await pool.query("INSERT INTO public.checklists (id,workspace_id,name,description) VALUES ($1,$2,'Roster','')", [checklistId, workspaceId])
    await pool.query("INSERT INTO public.checklist_items (id,checklist_id,label,sort_order) VALUES ($1,$2,'Unlock',1)", [itemId, checklistId])
    await pool.query("INSERT INTO public.roles (id,name,can_read,can_create,can_delete) VALUES ($1,$2,true,true,true)", [deleteOnlyRoleId, `checklist-delete-${deleteOnlyRoleId}`])
    await pool.query("INSERT INTO public.roles (id,name,can_read,can_update,can_delete) VALUES ($1,$2,true,true,true),($3,$4,true,true,false)", [updateDeleteRoleId, `checklist-reset-${updateDeleteRoleId}`, updateOnlyRoleId, `checklist-update-${updateOnlyRoleId}`])
    await pool.query("UPDATE public.workspace_users SET role_id=$3 WHERE workspace_id=$1 AND user_id=$2", [workspaceId, memberIds[0], deleteOnlyRoleId])
  })

  afterAll(async () => {
    if (!pool) return
    await pool.query("DELETE FROM public.workspaces WHERE id=$1", [workspaceId])
    await pool.query("DELETE FROM public.roles WHERE id=ANY($1::uuid[])", [[deleteOnlyRoleId, updateDeleteRoleId, updateOnlyRoleId]])
    await pool.query('DELETE FROM moc_auth."user" WHERE id=ANY($1::uuid[])', [memberIds])
    await pool.end()
  })

  async function invoke<T>(operation: PlatformOperation, input: unknown, activitySessionId?: string): Promise<T> {
    const actorId = memberIds[0]
    return withActor({ userId: actorId, workspaceId, role: "moc_app" }, async db => {
      if (activitySessionId) await db.query("SELECT set_config('moc.activity_session_id',$1,true)", [activitySessionId])
      return operation.run({ db, userId: actorId, workspaceId }, input) as Promise<T>
    })
  }

  function readAssignments(): Promise<{ members: Array<{ id: string }>; items: Record<string, Array<{ id: string }>> }> {
    return invoke(users.checklistAssignees, { checklistId, includeMembers: true })
  }

  test("assignment adds to roster, guarded removal and atomic clear work for delete-only roles", async () => {
    expect(await invoke<boolean>(checklists.addAssignee, { itemId, userId: memberIds[1] })).toBe(true)
    let listing = await readAssignments()
    expect(listing.members.map(user => user.id)).toEqual([memberIds[1]])
    expect(listing.items[itemId]?.map(user => user.id)).toEqual([memberIds[1]])
    await expect(invoke(users.checklistAssignees, { checklistId })).resolves.toEqual(listing.items)
    await expect(invoke(users.checklistAssignees, { checklistId, includeMembers: false })).resolves.toEqual(listing.items)
    await expect(invoke(users.checklistAssignees, { checklistId, includeMembers: "true" })).rejects.toThrow("Invalid includeMembers")
    expect((await pool!.query("SELECT event_type FROM public.item_activity WHERE item_kind='checklist' AND item_id=$1 AND event_type='member_added'", [checklistId])).rows).toHaveLength(1)

    await expect(invoke(checklists.removeMember, { checklistId, userId: memberIds[1] })).rejects.toThrow("Remove this member's item assignments first")
    await expect(invoke(checklists.addAssignee, { itemId: randomUUID(), userId: memberIds[1] })).rejects.toThrow("Checklist item not found")
    await expect(invoke(checklists.addMember, { checklistId, userId: randomUUID() })).rejects.toThrow("User is not a workspace member")

    expect(await invoke<string[]>(checklists.clearAssignments, { checklistId })).toEqual([memberIds[1]])
    listing = await readAssignments()
    expect(listing.members.map(user => user.id)).toEqual([memberIds[1]])
    expect(listing.items).toEqual({})
    await expect(invoke(users.checklistAssignees, { checklistId })).resolves.toEqual({})
    await invoke(checklists.removeMember, { checklistId, userId: memberIds[1] })
    expect((await readAssignments()).members).toEqual([])
    expect((await pool!.query("SELECT event_type FROM public.item_activity WHERE item_kind='checklist' AND item_id=$1 AND event_type='member_removed'", [checklistId])).rows).toHaveLength(1)

    await invoke(checklists.addMember, { checklistId, userId: memberIds[2] })
    await pool!.query("DELETE FROM public.workspace_users WHERE workspace_id=$1 AND user_id=$2", [workspaceId, memberIds[2]])
    expect((await readAssignments()).members).toEqual([])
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
    const listing = await readAssignments()
    expect(listing.items).toEqual({})
    expect(listing.members.map(member => member.id)).toEqual([userId])
  })

  test("resetRun rejects stale versions and resets progress plus assignments as one grouped operation", async () => {
    await pool!.query("UPDATE public.workspace_users SET role_id=$3 WHERE workspace_id=$1 AND user_id=$2", [workspaceId, memberIds[0], updateDeleteRoleId])
    const sectionId = randomUUID()
    const sectionItemId = randomUUID()
    const resetItemId = randomUUID()
    await pool!.query("INSERT INTO public.checklist_sections (id,checklist_id,name,sort_order) VALUES ($1,$2,'Room',1)", [sectionId, checklistId])
    await pool!.query("INSERT INTO public.checklist_items (id,checklist_id,section_id,label,checked,sort_order) VALUES ($1,$2,NULL,'Top level',true,1),($3,$2,$4,'Section task',true,1)", [resetItemId, checklistId, sectionItemId, sectionId])
    await pool!.query("INSERT INTO public.checklist_item_assignees (checklist_item_id,user_id) VALUES ($1,$2)", [resetItemId, memberIds[1]])
    const before = await invoke<{ updatedAt: string }>(checklists.getById, { id: checklistId })
    const sessionId = randomUUID()

    await pool!.query("UPDATE public.workspace_users SET role_id=$3 WHERE workspace_id=$1 AND user_id=$2", [workspaceId, memberIds[0], updateOnlyRoleId])
    await expect(invoke(checklists.resetRun, { checklistId, expectedUpdatedAt: before.updatedAt })).rejects.toMatchObject({ status: 403, code: "forbidden" })
    expect((await pool!.query("SELECT checked FROM public.checklist_items WHERE id=$1", [resetItemId])).rows[0].checked).toBe(true)
    expect((await pool!.query("SELECT 1 FROM public.checklist_item_assignees WHERE checklist_item_id=$1 AND user_id=$2", [resetItemId, memberIds[1]])).rows).toHaveLength(1)
    await pool!.query("UPDATE public.workspace_users SET role_id=$3 WHERE workspace_id=$1 AND user_id=$2", [workspaceId, memberIds[0], updateDeleteRoleId])

    const reset = await invoke<{ checklist: { updatedAt: string; items: Array<{ id: string; checked: boolean }>; sections: Array<{ id: string; items: Array<{ id: string; checked: boolean }> }> }; userIds: string[] }>(
      checklists.resetRun, { checklistId, expectedUpdatedAt: before.updatedAt }, sessionId,
    )
    expect(reset.userIds).toEqual([memberIds[1]])
    expect(reset.checklist.items).toEqual(expect.arrayContaining([
      { id: itemId, label: "Unlock", checked: false },
      { id: resetItemId, label: "Top level", checked: false },
    ]))
    expect(reset.checklist.sections).toEqual([{ id: sectionId, name: "Room", items: [{ id: sectionItemId, label: "Section task", checked: false }] }])
    expect(reset.checklist.updatedAt).not.toBe(before.updatedAt)
    const roster = (await readAssignments()).members.map(user => user.id)
    expect(roster).toHaveLength(2)
    expect(roster).toEqual(expect.arrayContaining([memberIds[0], memberIds[1]]))
    const activity = await pool!.query<{ activity_session_id: string; event_type: string }>("SELECT activity_session_id,event_type FROM public.item_activity WHERE item_kind='checklist' AND item_id=$1 AND activity_session_id=$2", [checklistId, sessionId])
    expect(activity.rows.map(row => row.event_type)).toEqual(expect.arrayContaining(["item_reopened", "assignee_removed"]))
    expect(activity.rows.every(row => row.activity_session_id === sessionId)).toBe(true)
    await expect(invoke(checklists.resetRun, { checklistId, expectedUpdatedAt: before.updatedAt })).rejects.toMatchObject({ status: 409, code: "stale_checklist" })
  })
})
