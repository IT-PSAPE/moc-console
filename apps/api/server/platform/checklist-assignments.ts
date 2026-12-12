import type { PlatformContext, PlatformOperation } from "./context.js"
import { objectInput, uuidField } from "./input.js"

// Use the same per-run lock as the roster trigger. Take it before writing so
// a concurrent reset sees the preceding assignment in a fresh SQL snapshot.
// Advisory locks also work for roles without UPDATE access to the run.
export async function lockRun({ db, workspaceId }: PlatformContext, checklistId: string): Promise<void> {
  const result = await db.query(`SELECT pg_advisory_xact_lock(hashtextextended(id::text,781234))
    FROM public.checklists WHERE workspace_id=$1 AND id=$2`, [workspaceId, checklistId])
  if (!result.rows.length) throw new Error("Checklist not found")
}

export async function clearRunAssignments({ db }: PlatformContext, checklistId: string): Promise<string[]> {
  const result = await db.query<{ user_id: string }>(`DELETE FROM public.checklist_item_assignees a USING public.checklist_items i
    WHERE a.checklist_item_id=i.id AND i.checklist_id=$1 RETURNING a.user_id`, [checklistId])
  return [...new Set(result.rows.map((row) => row.user_id))]
}

async function memberTarget(context: PlatformContext, value: unknown): Promise<{ checklistId: string; userId: string }> {
  const input = objectInput(value, ["checklistId", "userId"])
  const checklistId = uuidField(input, "checklistId")
  const userId = uuidField(input, "userId")
  await lockRun(context, checklistId)
  const result = await context.db.query("SELECT 1 FROM public.workspace_users WHERE workspace_id=$1 AND user_id=$2", [context.workspaceId, userId])
  if (!result.rows.length) throw new Error("User is not a workspace member")
  return { checklistId, userId }
}

async function itemTarget({ db, workspaceId }: PlatformContext, value: unknown): Promise<{ itemId: string; userId: string }> {
  const input = objectInput(value, ["itemId", "userId"])
  const itemId = uuidField(input, "itemId")
  const userId = uuidField(input, "userId")
  const result = await db.query<{ member: boolean }>(`SELECT pg_advisory_xact_lock(hashtextextended(c.id::text,781234)),
    EXISTS (SELECT 1 FROM public.workspace_users m WHERE m.workspace_id=$1 AND m.user_id=$3) AS member
    FROM public.checklists c JOIN public.checklist_items i ON i.checklist_id=c.id
    WHERE c.workspace_id=$1 AND i.id=$2`, [workspaceId, itemId, userId])
  if (!result.rows.length) throw new Error("Checklist item not found")
  if (!result.rows[0].member) throw new Error("User is not a workspace member")
  return { itemId, userId }
}

export const checklistAssignmentOperations: Record<string, PlatformOperation> = {
  addAssignee: { permission: "can_create", run: async (context, value) => {
    const { itemId, userId } = await itemTarget(context, value)
    const result = await context.db.query<{ id: string }>(`INSERT INTO checklist_item_assignees (checklist_item_id,user_id)
      VALUES ($1,$2) ON CONFLICT (checklist_item_id,user_id) DO NOTHING RETURNING id`, [itemId, userId])
    return result.rows.length > 0
  } },
  removeAssignee: { permission: "can_delete", run: async (context, value) => {
    const { itemId, userId } = await itemTarget(context, value)
    await context.db.query("DELETE FROM public.checklist_item_assignees WHERE checklist_item_id=$1 AND user_id=$2", [itemId, userId])
    return null
  } },
  addMember: { permission: "can_create", run: async (context, value) => {
    const { checklistId, userId } = await memberTarget(context, value)
    await context.db.query(`INSERT INTO public.checklist_members (checklist_id,workspace_id,user_id)
      VALUES ($1,$2,$3) ON CONFLICT (checklist_id,user_id) DO NOTHING`, [checklistId, context.workspaceId, userId])
    return null
  } },
  removeMember: { permission: "can_delete", run: async (context, value) => {
    const { checklistId, userId } = await memberTarget(context, value)
    const assigned = await context.db.query(`SELECT 1 FROM public.checklist_item_assignees a
      JOIN public.checklist_items i ON i.id=a.checklist_item_id WHERE i.checklist_id=$1 AND a.user_id=$2 LIMIT 1`, [checklistId, userId])
    if (assigned.rows.length) throw new Error("Remove this member's item assignments first")
    await context.db.query("DELETE FROM public.checklist_members WHERE checklist_id=$1 AND user_id=$2", [checklistId, userId])
    return null
  } },
  clearAssignments: { permission: "can_delete", run: async (context, value) => {
    const checklistId = uuidField(objectInput(value, ["checklistId"]), "checklistId")
    await lockRun(context, checklistId)
    return clearRunAssignments(context, checklistId)
  } },
}
