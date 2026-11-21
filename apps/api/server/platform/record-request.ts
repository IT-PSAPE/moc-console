import type { PlatformContext } from "./context.js"
import { objectInput, PlatformInputError, uuidField } from "./input.js"

type RequestLinkedTable = "checklists" | "bookings" | "venue_bookings" | "streams" | "zoom_meetings"

export async function setRecordRequest(context: PlatformContext, table: RequestLinkedTable, input: unknown): Promise<void> {
  const record = objectInput(input, ["id", "requestId", "expectedRequestId"])
  const id = uuidField(record, "id")
  const requestId = record.requestId === null ? null : uuidField(record, "requestId")
  const expectedRequestId = record.expectedRequestId === null ? null : uuidField(record, "expectedRequestId")
  await validateRequestLink(context, requestId)
  const result = await context.db.query(
    `UPDATE public.${table} SET request_id=$3
     WHERE workspace_id=$1 AND id=$2 AND request_id IS NOT DISTINCT FROM $4::uuid`,
    [context.workspaceId, id, requestId, expectedRequestId],
  )
  if (result.rowCount !== 0) return
  const { rows } = await context.db.query(
    `SELECT 1 FROM public.${table} WHERE workspace_id=$1 AND id=$2 FOR UPDATE`,
    [context.workspaceId, id],
  )
  if (rows.length) {
    throw Object.assign(new Error("The request link changed. Review the current link before trying again."), { status: 409, code: "stale_request_link" })
  }
  throw Object.assign(new Error("Record not found in this workspace"), { status: 404, code: "not_found" })
}

export async function validateRequestLink(context: PlatformContext, requestId: string | null): Promise<void> {
  if (requestId === null) return
  // Foreign keys acquire the reference lock on write. A row-locking SELECT
  // would require update permission on requests and exclude create-only roles.
  const request = await context.db.query<{ id: string }>(
    "SELECT id FROM public.requests WHERE workspace_id=$1 AND id=$2",
    [context.workspaceId, requestId],
  )
  if (!request.rows[0]) throw new PlatformInputError("Request not found in this workspace")
}
