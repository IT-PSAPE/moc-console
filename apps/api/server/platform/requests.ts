import { deleteObservedRecord } from "./observed-delete.js"
import type { Request, RequestCategoryDefinition, Status } from "@moc/types/requests"
import type { RequestAssigneeSummary } from "@moc/types/requests/assignee"
import { getCategoryLabel } from "@moc/types/requests"
import { normalizeRequestTrackingCode } from "@moc/types/tracking-code"
import type { PlatformOperation } from "./context.js"
import { objectInput, optionalStringField, PlatformInputError, stringField, timestampField, uuidField } from "./input.js"

type DbTimestamp = string | Date

function isoTimestamp(value: DbTimestamp): string {
  return value instanceof Date ? value.toISOString() : value
}

type RequestRow = {
  id: string; title: string; status: Status; category: string
  created_at: DbTimestamp; updated_at: DbTimestamp; due_date: DbTimestamp; requested_by: string
  who: string; what: string; when_text: string; where_text: string; why: string; how: string
  flow: string | null; category_name: string | null
}

type CategoryRow = {
  id: string; workspace_id: string; key: string; name: string; description: string | null
  active: boolean; sort_order: number; created_at: DbTimestamp; updated_at: DbTimestamp
}

const REQUEST_FIELDS = `requests.id, requests.title, requests.status, requests.category,
  requests.created_at, to_char(requests.updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at,
  requests.due_date, requests.requested_by, requests.who,
  requests.what, requests.when_text, requests.where_text, requests.why, requests.how,
  requests.flow, request_categories.name AS category_name`

function mapRequest(row: RequestRow): Request {
  return {
    id: row.id, title: row.title, status: row.status, category: row.category,
    categoryName: getCategoryLabel(row.category, row.category_name ?? undefined), createdAt: isoTimestamp(row.created_at),
    updatedAt: isoTimestamp(row.updated_at), dueDate: isoTimestamp(row.due_date), requestedBy: row.requested_by, who: row.who,
    what: row.what, when: row.when_text, where: row.where_text, why: row.why, how: row.how,
    flow: row.flow ?? undefined,
  }
}

function mapCategory(row: CategoryRow): RequestCategoryDefinition {
  return { id: row.id, workspaceId: row.workspace_id, key: row.key, name: row.name,
    description: row.description, active: row.active, sortOrder: row.sort_order,
    createdAt: isoTimestamp(row.created_at), updatedAt: isoTimestamp(row.updated_at) }
}

function requestUpdateInput(value: unknown): Omit<Request, "createdAt" | "categoryName"> {
  const input = objectInput(value, ["id", "title", "status", "category", "categoryName", "createdAt", "updatedAt", "dueDate", "requestedBy", "who", "what", "when", "where", "why", "how", "flow"])
  const status = stringField(input, "status")
  if (!["not_started", "in_progress", "completed", "archived"].includes(status)) throw new PlatformInputError("Invalid status")
  const updatedAt = timestampField(input, "updatedAt")
  return {
    id: uuidField(input, "id"), title: stringField(input, "title"),
    status: status as Status, category: stringField(input, "category"),
    updatedAt, dueDate: stringField(input, "dueDate"), requestedBy: stringField(input, "requestedBy"),
    who: stringField(input, "who"), what: stringField(input, "what"), when: stringField(input, "when"),
    where: stringField(input, "where"), why: stringField(input, "why"), how: stringField(input, "how"),
    flow: optionalStringField(input, "flow"),
  }
}

async function throwRequestConflict(db: Parameters<PlatformOperation["run"]>[0]["db"], workspaceId: string, id: string): Promise<never> {
  const existing = await db.query("SELECT 1 FROM requests WHERE id=$1 AND workspace_id=$2", [id, workspaceId])
  if (!existing.rows[0]) throw Object.assign(new Error("Request not found"), { status: 404, code: "not_found" })
  throw Object.assign(new Error("This request changed elsewhere. Review the latest details before trying again."), { status: 409, code: "stale_request" })
}

export const operations: Record<string, PlatformOperation> = {
  list: { permission: "can_read", run: async ({ db, workspaceId }) => {
    const result = await db.query<RequestRow>(`SELECT ${REQUEST_FIELDS} FROM requests
      LEFT JOIN request_categories ON request_categories.workspace_id = requests.workspace_id AND request_categories.key = requests.category
      WHERE requests.workspace_id = $1 AND requests.status <> 'archived' ORDER BY requests.due_date ASC`, [workspaceId])
    return result.rows.map(mapRequest)
  } },
  listByStatus: { permission: "can_read", run: async ({ db, workspaceId }, value) => {
    const input = objectInput(value, ["status"])
    const status = stringField(input, "status")
    if (!["not_started", "in_progress", "completed", "archived"].includes(status)) throw new PlatformInputError("Invalid status")
    const result = await db.query<RequestRow>(`SELECT ${REQUEST_FIELDS} FROM requests
      LEFT JOIN request_categories ON request_categories.workspace_id = requests.workspace_id AND request_categories.key = requests.category
      WHERE requests.workspace_id = $1 AND requests.status = $2 ORDER BY requests.due_date ASC`, [workspaceId, status])
    return result.rows.map(mapRequest)
  } },
  getById: { permission: "can_read", run: async ({ db, workspaceId }, value) => {
    const input = objectInput(value, ["id", "workspaceId"])
    const id = uuidField(input, "id")
    const result = await db.query<RequestRow>(`SELECT ${REQUEST_FIELDS} FROM requests
      LEFT JOIN request_categories ON request_categories.workspace_id = requests.workspace_id AND request_categories.key = requests.category
      WHERE requests.workspace_id = $1 AND requests.id = $2 LIMIT 1`, [workspaceId, id])
    return result.rows[0] ? mapRequest(result.rows[0]) : undefined
  } },
  findByTrackingCode: { permission: "can_read", run: async ({ db, workspaceId }, value) => {
    const input = objectInput(value, ["trackingCode"])
    const trackingCode = normalizeRequestTrackingCode(stringField(input, "trackingCode"))
    if (!trackingCode) throw new PlatformInputError("Invalid request tracking code")
    const result = await db.query<RequestRow>(`SELECT ${REQUEST_FIELDS} FROM requests
      LEFT JOIN request_categories ON request_categories.workspace_id = requests.workspace_id AND request_categories.key = requests.category
      WHERE requests.workspace_id = $1 AND requests.tracking_code = $2 LIMIT 1`, [workspaceId, trackingCode])
    return result.rows[0] ? mapRequest(result.rows[0]) : null
  } },
  listArchived: { permission: "can_read", run: async ({ db, workspaceId }) => {
    const result = await db.query<RequestRow>(`SELECT ${REQUEST_FIELDS} FROM requests
      LEFT JOIN request_categories ON request_categories.workspace_id = requests.workspace_id AND request_categories.key = requests.category
      WHERE requests.workspace_id = $1 AND requests.status = 'archived' ORDER BY requests.updated_at DESC`, [workspaceId])
    return result.rows.map(mapRequest)
  } },
  listAssignedIds: { permission: "can_read", run: async ({ db, userId, workspaceId }) => {
    const result = await db.query<{ id: string }>(`SELECT DISTINCT assignment.request_id AS id
      FROM request_assignees AS assignment
      JOIN requests ON requests.id = assignment.request_id
      WHERE requests.workspace_id = $1 AND assignment.user_id = $2 AND requests.status <> 'archived'
      ORDER BY assignment.request_id`, [workspaceId, userId])
    return result.rows.map((row) => row.id)
  } },
  listAssignees: { permission: "can_read", run: async ({ db, workspaceId }) => {
    const result = await db.query<{ request_id: string; id: string; name: string; surname: string; avatar_url: string | null }>(`SELECT assignment.request_id, member.id, member.name, member.surname, member.avatar_url
      FROM request_assignees AS assignment
      JOIN requests ON requests.id = assignment.request_id
      JOIN public.users AS member ON member.id = assignment.user_id
      WHERE requests.workspace_id = $1
      ORDER BY assignment.request_id, lower(member.name), lower(member.surname)`, [workspaceId])
    const byRequest: Record<string, RequestAssigneeSummary[]> = {}
    for (const row of result.rows) (byRequest[row.request_id] ??= []).push({ id: row.id, name: row.name, surname: row.surname, avatarUrl: row.avatar_url })
    return byRequest
  } },
  save: { permission: "can_update", run: async ({ db, workspaceId }, value) => {
    const input = objectInput(value, ["request"])
    const request = requestUpdateInput(input.request)
    const result = await db.query<RequestRow>(`WITH saved AS (UPDATE requests
      SET title=$3, status=$4, category=$5, due_date=$6, requested_by=$7,
          who=$8, what=$9, when_text=$10, where_text=$11, why=$12, how=$13, flow=$14
      WHERE id=$1 AND workspace_id=$2 AND updated_at=$15::timestamptz
      RETURNING *) SELECT ${REQUEST_FIELDS} FROM saved AS requests
      LEFT JOIN request_categories ON request_categories.workspace_id=requests.workspace_id AND request_categories.key=requests.category`, [request.id, workspaceId, request.title, request.status,
        request.category, request.dueDate, request.requestedBy, request.who,
        request.what, request.when, request.where, request.why, request.how, request.flow ?? null, request.updatedAt])
    if (!result.rows[0]) await throwRequestConflict(db, workspaceId, request.id)
    return mapRequest(result.rows[0])
  } },
  setStatus: { permission: "can_update", run: async ({ db, workspaceId }, value) => {
    const input = objectInput(value, ["id", "status", "expectedUpdatedAt"])
    const id = uuidField(input, "id")
    const status = stringField(input, "status")
    if (!["not_started", "in_progress", "completed", "archived"].includes(status)) throw new PlatformInputError("Invalid status")
    const expectedUpdatedAt = timestampField(input, "expectedUpdatedAt")
    const result = await db.query<RequestRow>(`WITH saved AS (
      UPDATE requests SET status=$3 WHERE workspace_id=$1 AND id=$2 AND updated_at=$4::timestamptz RETURNING *
    ) SELECT ${REQUEST_FIELDS} FROM saved AS requests
      LEFT JOIN request_categories ON request_categories.workspace_id=requests.workspace_id AND request_categories.key=requests.category`, [workspaceId, id, status, expectedUpdatedAt])
    if (!result.rows[0]) await throwRequestConflict(db, workspaceId, id)
    return mapRequest(result.rows[0])
  } },
  delete: {
    permission: "can_delete",
    run: (context, value) => deleteObservedRecord(context, objectInput(value, ["id", "expectedUpdatedAt"]), "requests", "request"),
  },
  addAssignee: { permission: "can_write", run: async ({ db, workspaceId }, value) => {
    const input = objectInput(value, ["requestId", "userId", "duty"])
    const requestId = uuidField(input, "requestId")
    const userId = uuidField(input, "userId")
    const duty = stringField(input, "duty")
    const result = await db.query<{ changed: boolean }>(
      "SELECT public.set_request_assignee($1, $2, $3, $4) AS changed", [workspaceId, requestId, userId, duty])
    return result.rows[0].changed
  } },
  removeAssignee: { permission: "can_delete", run: async ({ db, workspaceId }, value) => {
    const input = objectInput(value, ["requestId", "userId"])
    await db.query("SELECT public.remove_request_assignee($1, $2, $3)", [workspaceId, uuidField(input, "requestId"), uuidField(input, "userId")])
    return null
  } },
  listCategories: { permission: "can_read", run: async ({ db, workspaceId }) => {
    const result = await db.query<CategoryRow>(`SELECT id, workspace_id, key, name, description, active, sort_order, created_at, updated_at
      FROM request_categories WHERE workspace_id=$1 ORDER BY sort_order ASC, name ASC`, [workspaceId])
    return result.rows.map(mapCategory)
  } },
  createCategory: { permission: "can_manage_roles", run: async ({ db, workspaceId }, value) => {
    const input = objectInput(value, ["key", "name", "description", "workspaceId"])
    const result = await db.query<CategoryRow>(`INSERT INTO request_categories (workspace_id,key,name,description)
      VALUES ($1,$2,$3,$4) RETURNING id,workspace_id,key,name,description,active,sort_order,created_at,updated_at`,
      [workspaceId, stringField(input, "key"), stringField(input, "name"), optionalStringField(input, "description") ?? null])
    return mapCategory(result.rows[0])
  } },
  updateCategory: { permission: "can_manage_roles", run: async ({ db, workspaceId }, value) => {
    const input = objectInput(value, ["id", "name"])
    const result = await db.query<CategoryRow>(`UPDATE request_categories SET name=$3
      WHERE workspace_id=$1 AND id=$2 RETURNING id,workspace_id,key,name,description,active,sort_order,created_at,updated_at`,
      [workspaceId, uuidField(input, "id"), stringField(input, "name")])
    if (!result.rows[0]) throw new Error("Request category not found")
    return mapCategory(result.rows[0])
  } },
  setCategoryActive: { permission: "can_manage_roles", run: async ({ db, workspaceId }, value) => {
    const input = objectInput(value, ["id", "active"])
    if (typeof input.active !== "boolean") throw new PlatformInputError("Invalid active")
    await db.query("UPDATE request_categories SET active=$3 WHERE workspace_id=$1 AND id=$2", [workspaceId, uuidField(input, "id"), input.active])
    return null
  } },
  deleteCategory: { permission: "can_manage_roles", run: async ({ db, workspaceId }, value) => {
    const input = objectInput(value, ["id"])
    try {
      await db.query("DELETE FROM request_categories WHERE workspace_id=$1 AND id=$2", [workspaceId, uuidField(input, "id")])
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === "23503") {
        const conflict = new Error("This category has requests, so it can't be deleted. Deactivate it instead.")
        Object.assign(conflict, { code: "category_in_use", status: 409 })
        throw conflict
      }
      throw error
    }
    return null
  } },
}
