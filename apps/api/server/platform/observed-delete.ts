import type { PlatformContext } from "./context.js"
import { timestampField, uuidField } from "./input.js"

type ObservedDeleteTable = "requests" | "broadcasts" | "equipment" | "equipment_kits" | "bookings" | "checklist_templates" | "checklists"

export async function throwObservedDeleteConflict({ db, workspaceId }: PlatformContext, table: ObservedDeleteTable, id: string, label: string): Promise<never> {
  const current = await db.query(`SELECT 1 FROM public.${table} WHERE workspace_id=$1 AND id=$2`, [workspaceId, id])
  if (!current.rows.length) {
    throw Object.assign(new Error(`The ${label} was not found.`), { status: 404, code: "not_found" })
  }
  throw Object.assign(new Error(`The ${label} changed after you opened the confirmation. Refresh and review the latest details before deleting.`), { status: 409, code: "stale_delete" })
}

export async function deleteObservedRecord(context: PlatformContext, input: Record<string, unknown>, table: ObservedDeleteTable, label: string): Promise<null> {
  const { db, workspaceId } = context
  const id = uuidField(input, "id")
  const expectedUpdatedAt = timestampField(input, "expectedUpdatedAt")
  const result = await db.query(`DELETE FROM public.${table} WHERE workspace_id=$1 AND id=$2 AND updated_at=$3::timestamptz`, [workspaceId, id, expectedUpdatedAt])
  if (result.rowCount === 0) await throwObservedDeleteConflict(context, table, id, label)
  return null
}
