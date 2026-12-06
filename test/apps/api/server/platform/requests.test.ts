import { describe, expect, test } from "vitest"
import type { PlatformContext } from "../../../../../apps/api/server/platform/context"
import { operations } from "../../../../../apps/api/server/platform/requests.ts"

function makeContext(query: (text: string, values?: readonly unknown[]) => Promise<{ rows: unknown[] }>): PlatformContext {
  return {
    db: { query } as unknown as PlatformContext["db"],
    userId: "user-1",
    workspaceId: "verified-workspace",
  }
}

describe("request platform operations", () => {
  test("lists non-archived requests from the verified workspace in due-date order", async () => {
    let sql = ""
    let values: readonly unknown[] = []
    const context = makeContext(async (text, params) => {
      sql = text
      values = params ?? []
      return { rows: [{ id: "request-1", title: "Replace cable", status: "in_progress", category: "event", category_name: "Event", created_at: "created", updated_at: "updated", due_date: "due", requested_by: "Alex", who: "crew", what: "cable", when_text: "soon", where_text: "hall", why: "broken", how: "replace", flow: null }] }
    })

    const requests = await operations.list.run(context, {})

    expect(sql).toContain("requests.status <> 'archived'")
    expect(sql).toContain("ORDER BY requests.due_date ASC")
    expect(sql).not.toContain("tracking_code")
    expect(values).toEqual(["verified-workspace"])
    expect(requests).toMatchObject([{ id: "request-1", categoryName: "Event", requestedBy: "Alex" }])
    expect(operations.list.permission).toBe("can_read")
  })

  test.each(["REQ-ABC123", "REQ-ABC123000000"])("looks up archived records by the complete tracking code %s", async code => {
    const context = makeContext(async (text, params) => {
      expect(text).toContain("WHERE requests.workspace_id = $1 AND requests.tracking_code = $2 LIMIT 1")
      expect(text).not.toContain("WHERE requests.status")
      expect(params).toEqual(["verified-workspace", code])
      return { rows: [{ id: "request-1", title: "Replace cable", tracking_code: code, status: "archived", category: "event", category_name: "Event", created_at: "created", updated_at: "updated", due_date: "due", requested_by: "Alex", who: "crew", what: "cable", when_text: "soon", where_text: "hall", why: "broken", how: "replace", flow: null }] }
    })

    const operation = operations.findByTrackingCode
    const result = await operation.run(context, { trackingCode: ` ${code.toLowerCase()}  ` })

    expect(operation.permission).toBe("can_read")
    expect(result).toMatchObject({ id: "request-1", status: "archived" })
    expect(result).not.toHaveProperty("trackingCode")
    expect(result).not.toHaveProperty("tracking_code")
  })

  test("returns no match for absent codes and rejects partial, foreign-prefix, and conflicting-scope input", async () => {
    const operation = operations.findByTrackingCode
    const empty = makeContext(async () => ({ rows: [] }))
    const unexpectedQuery = makeContext(async () => { throw new Error("Unexpected SQL query") })

    await expect(operation.run(empty, { trackingCode: "REQ-ABC123" })).resolves.toBeNull()
    await expect(operation.run(unexpectedQuery, { trackingCode: "REQ-ABC" })).rejects.toThrow("Invalid request tracking code")
    await expect(operation.run(unexpectedQuery, { trackingCode: "VEN-ABC123" })).rejects.toThrow("Invalid request tracking code")
    await expect(operation.run(unexpectedQuery, { trackingCode: "REQ-ABC123", workspaceId: "foreign" })).rejects.toThrow("Unexpected input field")
  })

  test("renames a request type without writing its stable key or stored description", async () => {
    let sql = ""
    let values: readonly unknown[] = []
    const categoryId = "00000000-0000-4000-8000-000000000010"
    const context = makeContext(async (text, params) => {
      sql = text
      values = params ?? []
      return { rows: [{ id: categoryId, workspace_id: "verified-workspace", key: "custom_equipment", name: "Production gear", description: "Request equipment for a production.", active: true, sort_order: 4, created_at: "created", updated_at: "updated" }] }
    })

    const category = await operations.updateCategory.run(context, { id: categoryId, name: "Production gear" })

    expect(sql).toContain("UPDATE request_categories SET name=$3")
    expect(sql).not.toContain("description=")
    expect(sql).not.toContain("SET key=")
    expect(values).toEqual(["verified-workspace", categoryId, "Production gear"])
    expect(category).toMatchObject({ id: categoryId, key: "custom_equipment", name: "Production gear", description: "Request equipment for a production." })
    await expect(operations.updateCategory.run(context, { id: categoryId, name: "Production gear", description: null })).rejects.toThrow("Unexpected input field")
  })

  test("uses workspace read permission for the type list and management permission for type changes", () => {
    expect(operations.listCategories.permission).toBe("can_read")
    expect(operations.createCategory.permission).toBe("can_manage_roles")
    expect(operations.updateCategory.permission).toBe("can_manage_roles")
    expect(operations.setCategoryActive.permission).toBe("can_manage_roles")
    expect(operations.deleteCategory.permission).toBe("can_manage_roles")
  })

  test("lists the authenticated user's assigned request ids within the verified workspace", async () => {
    let sql = ""
    let values: readonly unknown[] = []
    const context = makeContext(async (text, params) => {
      sql = text
      values = params ?? []
      return { rows: [{ id: "request-1" }, { id: "request-2" }] }
    })

    const ids = await operations.listAssignedIds.run(context, { userId: "forged-user", workspaceId: "forged-workspace" })

    expect(sql).toContain("JOIN requests ON requests.id = assignment.request_id")
    expect(sql).toContain("requests.workspace_id = $1 AND assignment.user_id = $2")
    expect(sql).toContain("requests.status <> 'archived'")
    expect(values).toEqual(["verified-workspace", "user-1"])
    expect(ids).toEqual(["request-1", "request-2"])
    expect(operations.listAssignedIds.permission).toBe("can_read")
  })

  test("lists every assignee of the verified workspace's requests in one query, keyed by request", async () => {
    let sql = ""
    let values: readonly unknown[] = []
    const context = makeContext(async (text, params) => {
      sql = text
      values = params ?? []
      return { rows: [
        { request_id: "request-1", id: "user-1", name: "Thandi", surname: "Mokoena", avatar_url: null },
        { request_id: "request-1", id: "user-2", name: "Zola", surname: "Dlamini", avatar_url: "https://example.test/zola.png" },
        { request_id: "request-2", id: "user-2", name: "Zola", surname: "Dlamini", avatar_url: "https://example.test/zola.png" },
      ] }
    })

    const assignees = await operations.listAssignees.run(context, { workspaceId: "forged-workspace" })

    expect(sql).toContain("requests.workspace_id = $1")
    expect(values).toEqual(["verified-workspace"])
    expect(assignees).toEqual({
      "request-1": [
        { id: "user-1", name: "Thandi", surname: "Mokoena", avatarUrl: null },
        { id: "user-2", name: "Zola", surname: "Dlamini", avatarUrl: "https://example.test/zola.png" },
      ],
      "request-2": [{ id: "user-2", name: "Zola", surname: "Dlamini", avatarUrl: "https://example.test/zola.png" }],
    })
    expect(operations.listAssignees.permission).toBe("can_read")
  })

  test("normalizes PostgreSQL timestamp values to ISO strings", async () => {
    const createdAt = new Date("2026-10-04T10:15:30.000Z")
    const updatedAt = new Date("2026-10-04T10:20:30.000Z")
    const dueDate = new Date("2026-10-05T10:15:30.000Z")
    const context = makeContext(async () => ({ rows: [{
      id: "request-1", title: "Replace cable", status: "in_progress", category: "event",
      category_name: "Event", created_at: createdAt, updated_at: updatedAt, due_date: dueDate,
      requested_by: "Alex", who: "crew", what: "cable", when_text: "soon", where_text: "hall",
      why: "broken", how: "replace", flow: null,
    }] }))

    const [request] = await operations.list.run(context, {}) as Array<{ createdAt: string; updatedAt: string; dueDate: string }>

    expect(request).toMatchObject({
      createdAt: createdAt.toISOString(),
      updatedAt: updatedAt.toISOString(),
      dueDate: dueDate.toISOString(),
    })
  })

  test("updates requests within the verified workspace and returns the category", async () => {
    let sql = ""
    let values: readonly unknown[] = []
    const request = {
      id: "00000000-0000-4000-8000-000000000001", title: "Replace cable", status: "in_progress",
      category: "event", createdAt: "2026-10-04T10:15:30.000Z", updatedAt: "2026-10-04T10:20:30.000Z",
      dueDate: "2026-10-05T10:15:30.000Z", requestedBy: "Alex", who: "crew", what: "cable", when: "soon",
      where: "hall", why: "broken", how: "replace",
    }
    const context = makeContext(async (text, params) => {
      sql = text
      values = params ?? []
      return { rows: [{ id: request.id, title: request.title, status: request.status,
        category: request.category, category_name: "Event", created_at: request.createdAt, updated_at: request.updatedAt,
        due_date: request.dueDate, requested_by: request.requestedBy, who: request.who, what: request.what,
        when_text: request.when, where_text: request.where, why: request.why, how: request.how,
        flow: null }] }
    })

    const saved = await operations.save.run(context, { request })

    expect(operations.save.permission).toBe("can_update")
    expect(sql).toContain("WITH saved AS (UPDATE requests")
    expect(sql).toContain("WHERE id=$1 AND workspace_id=$2")
    expect(sql).toContain("updated_at=$15::timestamptz")
    expect(sql).toContain("RETURNING *) SELECT requests.id")
    expect(sql).toContain("LEFT JOIN request_categories ON request_categories.workspace_id=requests.workspace_id")
    expect(values.slice(0, 2)).toEqual([request.id, context.workspaceId])
    expect(values).not.toContain(request.createdAt)
    expect(values.at(-1)).toBe(request.updatedAt)
    expect(saved).toMatchObject({ id: request.id, categoryName: "Event" })

    const empty = makeContext(async () => ({ rows: [] }))
    await expect(operations.save.run(empty, { request })).rejects.toThrow("Request not found")
    const stale = makeContext(async (text) => ({ rows: text.startsWith("SELECT 1") ? [{ exists: 1 }] : [] }))
    await expect(operations.save.run(stale, { request })).rejects.toMatchObject({ status: 409, code: "stale_request" })
    await expect(operations.save.run(context, { request: { ...request, updatedAt: "yesterday" } })).rejects.toThrow("Invalid updatedAt")
  })

  test("ignores a forged workspace field and scopes request lookup to platform context", async () => {
    let values: readonly unknown[] = []
    const context = makeContext(async (_text, params) => {
      values = params ?? []
      return { rows: [] }
    })

    const request = await operations.getById.run(context, {
      id: "00000000-0000-4000-8000-000000000001",
      workspaceId: "forged-workspace",
    })

    expect(values).toEqual(["verified-workspace", "00000000-0000-4000-8000-000000000001"])
    expect(request).toBeUndefined()
  })

  test("keeps archived history ordering and scopes the query to verified workspace", async () => {
    let sql = ""
    const context = makeContext(async (text) => {
      sql = text
      return { rows: [] }
    })

    await operations.listArchived.run(context, { workspaceId: "forged-workspace" })

    expect(sql).toContain("requests.status = 'archived'")
    expect(sql).toContain("ORDER BY requests.updated_at DESC")
  })

  test("assignment mutations preserve the database change result and verified workspace", async () => {
    const calls: Array<{ text: string; values?: readonly unknown[] }> = []
    let changed = true
    const context = makeContext(async (text, values) => {
      calls.push({ text, values })
      return { rows: [{ changed }] }
    })
    const input = { requestId: "00000000-0000-4000-8000-000000000001", userId: "00000000-0000-4000-8000-000000000002", duty: "camera" }
    expect(await operations.addAssignee.run(context, input)).toBe(true)
    changed = false
    expect(await operations.addAssignee.run(context, input)).toBe(false)
    expect(calls[0]).toEqual({ text: "SELECT public.set_request_assignee($1, $2, $3, $4) AS changed", values: [context.workspaceId, input.requestId, input.userId, input.duty] })
    expect(await operations.removeAssignee.run(context, { requestId: input.requestId, userId: input.userId })).toBeNull()
    expect(calls[2]).toEqual({ text: "SELECT public.remove_request_assignee($1, $2, $3)", values: [context.workspaceId, input.requestId, input.userId] })
    expect(operations.addAssignee.permission).toBe("can_write")
    expect(operations.removeAssignee.permission).toBe("can_delete")
  })

})
