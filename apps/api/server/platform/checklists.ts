import { randomUUID } from "node:crypto"
import { deleteObservedRecord } from "./observed-delete.js"
import { setRecordRequest } from "./record-request.js"
import { checklistAssignmentOperations, clearRunAssignments, lockRun } from "./checklist-assignments.js"
import { updateExistingChecklistStructure } from "./checklist-structure-updates.js"
import { copyChecklist } from "@moc/utils/checklist-copy"
import { withEntityCreationReceipt } from "./entity-creation-receipt.js"
import type { Checklist, ChecklistItem, ChecklistSection } from "@moc/types/checklists"
import type { PlatformOperation } from "./context.js"
import { objectInput, optionalStringField, optionalUuidField, PlatformInputError, stringField, uuidField } from "./input.js"

const updatedAtColumn = `to_char(updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`
type DbTimestamp = string | Date
type HeaderRow = { id: string; workspace_id: string; name: string; description: string; created_at: DbTimestamp; updated_at: DbTimestamp; scheduled_at?: DbTimestamp | null; request_id?: string | null }
type SectionRow = { id: string; checklist_id?: string; checklist_template_id?: string; name: string; sort_order: number }
type ItemRow = { id: string; checklist_id?: string; checklist_template_id?: string; section_id?: string | null; template_section_id?: string | null; label: string; checked?: boolean; sort_order: number }
type RelatedRow = { id: string; name: string; completed_items: number; total_items: number }
type TemplateSnapshot = HeaderRow & { sections: SectionRow[]; items: ItemRow[] }

function isoTimestamp(value: DbTimestamp | null | undefined): string | undefined {
  return value == null ? undefined : value instanceof Date ? value.toISOString() : value
}

function mapChecklist(header: HeaderRow, sections: SectionRow[], items: ItemRow[], kind: Checklist["kind"]): Checklist {
  const template = kind === "template"
  const filteredSections = sections.filter((row) => (template ? row.checklist_template_id : row.checklist_id) === header.id)
  const filteredItems = items.filter((row) => (template ? row.checklist_template_id : row.checklist_id) === header.id)
  const bySection = (sectionId: string | null) => filteredItems
    .filter((row) => (template ? row.template_section_id ?? null : row.section_id ?? null) === sectionId)
    .sort((left, right) => left.sort_order - right.sort_order)
    .map((row): ChecklistItem => ({ id: row.id, label: row.label, checked: template ? false : row.checked ?? false }))
  const mappedSections: ChecklistSection[] = filteredSections
    .sort((left, right) => left.sort_order - right.sort_order)
    .map((row) => ({ id: row.id, name: row.name, items: bySection(row.id) }))
  return {
    id: header.id, kind, name: header.name, description: header.description,
    ...(template ? {} : { scheduledAt: isoTimestamp(header.scheduled_at), requestId: header.request_id ?? undefined }),
    items: bySection(null), sections: mappedSections, createdAt: isoTimestamp(header.created_at) ?? "", updatedAt: isoTimestamp(header.updated_at) ?? "",
  }
}

async function loadOne(db: Parameters<PlatformOperation["run"]>[0]["db"], workspaceId: string, id: string): Promise<Checklist | undefined> {
  const templateResult = await db.query<HeaderRow>(`SELECT id,workspace_id,name,description,created_at,${updatedAtColumn} AS updated_at
    FROM checklist_templates WHERE workspace_id=$1 AND id=$2`, [workspaceId, id])
  if (templateResult.rows[0]) {
    const sections = await db.query<SectionRow>("SELECT id, checklist_template_id, name, sort_order FROM template_sections WHERE checklist_template_id=$1", [id])
    const items = await db.query<ItemRow>("SELECT id, checklist_template_id, template_section_id, label, sort_order FROM template_items WHERE checklist_template_id=$1", [id])
    return mapChecklist(templateResult.rows[0], sections.rows, items.rows, "template")
  }
  const runResult = await db.query<HeaderRow>(`SELECT id,workspace_id,name,description,scheduled_at,request_id,created_at,${updatedAtColumn} AS updated_at
    FROM checklists WHERE workspace_id=$1 AND id=$2`, [workspaceId, id])
  if (!runResult.rows[0]) return undefined
  const sections = await db.query<SectionRow>("SELECT id, checklist_id, name, sort_order FROM checklist_sections WHERE checklist_id=$1", [id])
  const items = await db.query<ItemRow>("SELECT id, checklist_id, section_id, label, checked, sort_order FROM checklist_items WHERE checklist_id=$1", [id])
  return mapChecklist(runResult.rows[0], sections.rows, items.rows, "instance")
}

async function loadTemplateSnapshot(db: Parameters<PlatformOperation["run"]>[0]["db"], workspaceId: string, id: string): Promise<Checklist | undefined> {
  // Read all of the template in one snapshot. A row lock would also require update permission.
  const result = await db.query<TemplateSnapshot>(`SELECT id,workspace_id,name,description,created_at,${updatedAtColumn} AS updated_at,
    COALESCE((SELECT json_agg(section) FROM template_sections AS section WHERE section.checklist_template_id=$2), '[]') AS sections,
    COALESCE((SELECT json_agg(item) FROM template_items AS item WHERE item.checklist_template_id=$2), '[]') AS items
    FROM checklist_templates WHERE workspace_id=$1 AND id=$2`, [workspaceId, id])
  const source = result.rows[0]
  return source ? mapChecklist(source, source.sections, source.items, "template") : undefined
}

async function loadAll(db: Parameters<PlatformOperation["run"]>[0]["db"], workspaceId: string): Promise<Checklist[]> {
  // The actor and workspace permissions belong to this transaction's one client.
  const templates = await db.query<HeaderRow>(`SELECT id,workspace_id,name,description,created_at,${updatedAtColumn} AS updated_at FROM checklist_templates WHERE workspace_id=$1 ORDER BY created_at DESC`, [workspaceId])
  const runs = await db.query<HeaderRow>(`SELECT id,workspace_id,name,description,scheduled_at,request_id,created_at,${updatedAtColumn} AS updated_at FROM checklists WHERE workspace_id=$1 ORDER BY scheduled_at ASC`, [workspaceId])
  const templateIds = templates.rows.map((row) => row.id)
  const runIds = runs.rows.map((row) => row.id)
  const templateSections = templateIds.length ? (await db.query<SectionRow>("SELECT id,checklist_template_id,name,sort_order FROM template_sections WHERE checklist_template_id=ANY($1::uuid[])", [templateIds])).rows : []
  const templateItems = templateIds.length ? (await db.query<ItemRow>("SELECT id,checklist_template_id,template_section_id,label,sort_order FROM template_items WHERE checklist_template_id=ANY($1::uuid[])", [templateIds])).rows : []
  const runSections = runIds.length ? (await db.query<SectionRow>("SELECT id,checklist_id,name,sort_order FROM checklist_sections WHERE checklist_id=ANY($1::uuid[])", [runIds])).rows : []
  const runItems = runIds.length ? (await db.query<ItemRow>("SELECT id,checklist_id,section_id,label,checked,sort_order FROM checklist_items WHERE checklist_id=ANY($1::uuid[])", [runIds])).rows : []
  return [
    ...templates.rows.map((row) => mapChecklist(row, templateSections, templateItems, "template")),
    ...runs.rows.map((row) => mapChecklist(row, runSections, runItems, "instance")),
  ]
}

function parseChecklist(value: unknown): Checklist {
  const input = objectInput(value, ["id", "kind", "templateId", "name", "description", "scheduledAt", "requestId", "items", "sections", "createdAt", "updatedAt"])
  if (input.kind !== "template" && input.kind !== "instance") throw new PlatformInputError("Invalid checklist kind")
  if (!Array.isArray(input.items) || !Array.isArray(input.sections)) throw new PlatformInputError("Invalid checklist structure")
  const parseItems = (value: unknown): ChecklistItem[] => {
    if (!Array.isArray(value)) throw new PlatformInputError("Invalid checklist items")
    return value.map((entry) => {
      const item = objectInput(entry, ["id", "label", "checked"])
      if (typeof item.checked !== "boolean") throw new PlatformInputError("Invalid checklist item")
      return { id: uuidField(item, "id"), label: stringField(item, "label"), checked: item.checked }
    })
  }
  const sections = input.sections.map((entry): ChecklistSection => {
    const section = objectInput(entry, ["id", "name", "items"])
    return { id: uuidField(section, "id"), name: stringField(section, "name"), items: parseItems(section.items) }
  })
  return {
    id: uuidField(input, "id"), kind: input.kind, templateId: optionalUuidField(input, "templateId"),
    name: stringField(input, "name"), description: stringField(input, "description"),
    scheduledAt: optionalStringField(input, "scheduledAt"), requestId: optionalUuidField(input, "requestId"),
    items: parseItems(input.items), sections, createdAt: stringField(input, "createdAt"), updatedAt: stringField(input, "updatedAt"),
  }
}

function toRpcStructure(checklist: Checklist): Record<string, unknown> {
  return {
    items: checklist.items.map((item, index) => ({ id: item.id, label: item.label, checked: checklist.kind === "instance" && item.checked, sort_order: index + 1 })),
    sections: checklist.sections.map((section, sectionIndex) => ({
      id: section.id, name: section.name, sort_order: sectionIndex + 1,
      items: section.items.map((item, itemIndex) => ({ id: item.id, label: item.label, checked: checklist.kind === "instance" && item.checked, sort_order: itemIndex + 1 })),
    })),
  }
}

export const operations: Record<string, PlatformOperation> = {
  create: { permission: "can_create", run: async (context, value) => {
    const input = objectInput(value, ["checklist"])
    const checklist = parseChecklist(input.checklist)
    return withEntityCreationReceipt(context, { kind: checklist.kind === "template" ? "checklist-template" : "checklist-run", id: checklist.id }, async () => {
      if (await loadOne(context.db, context.workspaceId, checklist.id)) {
        throw Object.assign(new Error("A checklist with this ID already exists."), { status: 409, code: "conflict" })
      }
      return operations.save.run(context, { checklist }) as Promise<Checklist>
    }, async () => {
      const saved = await loadOne(context.db, context.workspaceId, checklist.id)
      return saved?.kind === checklist.kind ? saved : undefined
    })
  } },
  setRequest: { permission: "can_update", run: async (context, input) => { await setRecordRequest(context, "checklists", input); return null } },
  list: { permission: "can_read", run: async ({ db, workspaceId }) => loadAll(db, workspaceId) },
  listAssignedItemIds: { permission: "can_read", run: async ({ db, userId, workspaceId }) => {
    const result = await db.query<{ id: string }>(`SELECT assignment.checklist_item_id AS id
      FROM checklist_item_assignees AS assignment
      JOIN checklist_items AS item ON item.id = assignment.checklist_item_id
      JOIN checklists AS checklist ON checklist.id = item.checklist_id
      WHERE checklist.workspace_id = $1 AND assignment.user_id = $2`, [workspaceId, userId])
    return result.rows.map((row) => row.id)
  } },
  getById: { permission: "can_read", run: async ({ db, workspaceId }, value) => {
    const input = objectInput(value, ["id", "workspaceId"])
    return loadOne(db, workspaceId, uuidField(input, "id"))
  } },
  getRelatedToRequest: { permission: "can_read", run: async ({ db, workspaceId }, value) => {
    const input = objectInput(value, ["workspaceId", "requestId"])
    const result = await db.query<RelatedRow>(`SELECT checklist.id, checklist.name,
      count(item.id) FILTER (WHERE item.checked) AS completed_items, count(item.id) AS total_items
      FROM checklists AS checklist LEFT JOIN checklist_items AS item ON item.checklist_id=checklist.id
      WHERE checklist.workspace_id=$1 AND checklist.request_id=$2
      GROUP BY checklist.id ORDER BY checklist.scheduled_at ASC`, [workspaceId, uuidField(input, "requestId")])
    return result.rows.map((row) => ({ id: row.id, name: row.name, completedItems: Number(row.completed_items), totalItems: Number(row.total_items) }))
  } },
  save: { permission: "can_write", run: async ({ db, workspaceId }, value) => {
    const input = objectInput(value, ["checklist", "expectedUpdatedAt"])
    const checklist = parseChecklist(input.checklist)
    const expectedUpdatedAt = optionalStringField(input, "expectedUpdatedAt") ?? null
    const table = checklist.kind === "template" ? "checklist_templates" : "checklists"
    const existing = await db.query<{ id: string; matches: boolean }>(
      `SELECT id, ($3::timestamptz IS NULL OR updated_at=$3::timestamptz) AS matches FROM ${table} WHERE workspace_id=$1 AND id=$2 FOR UPDATE`,
      [workspaceId, checklist.id, expectedUpdatedAt],
    )
    if (expectedUpdatedAt && !existing.rows[0]) throw new Error("Checklist not found")
    if (existing.rows[0] && !existing.rows[0].matches) {
      const conflict = new Error("This checklist changed elsewhere. Your changes are kept here. Discard and reload to review the saved version.")
      Object.assign(conflict, { status: 409, code: "conflict" })
      throw conflict
    }
    const current = existing.rows[0] ? await loadOne(db, workspaceId, checklist.id) : undefined
    if (checklist.kind === "template") {
      const result = existing.rows[0]
        ? await db.query<{ id: string }>("UPDATE checklist_templates SET name=$3,description=$4,updated_at=now() WHERE id=$1 AND workspace_id=$2 RETURNING id", [checklist.id, workspaceId, checklist.name, checklist.description])
        : await db.query<{ id: string }>("INSERT INTO checklist_templates (id,workspace_id,name,description,created_at,updated_at) VALUES ($1,$2,$3,$4,$5,now()) RETURNING id", [checklist.id, workspaceId, checklist.name, checklist.description, checklist.createdAt])
      if (!result.rows[0]) throw new Error("Checklist not found")
      if (!await updateExistingChecklistStructure(db, current, checklist)) {
        await db.query("SELECT public.save_template_checklist_structure($1::uuid,$2::jsonb)", [checklist.id, JSON.stringify(toRpcStructure(checklist))])
      }
    } else {
      // Origin is set on creation or by setRequest. Ordinary content saves
      // preserve the stored link, including when the editor has a stale snapshot.
      const initialRequestId = existing.rows[0] ? null : checklist.requestId ?? null
      if (initialRequestId) {
        const request = await db.query<{ id: string }>("SELECT id FROM requests WHERE workspace_id=$1 AND id=$2", [workspaceId, initialRequestId])
        if (!request.rows[0]) throw new Error("Request not found")
      }
      const result = existing.rows[0]
        ? await db.query<{ id: string }>(`UPDATE checklists SET name=$3,description=$4,
            scheduled_at=COALESCE($5::timestamptz,scheduled_at),updated_at=now()
            WHERE id=$1 AND workspace_id=$2 RETURNING id`,
          [checklist.id, workspaceId, checklist.name, checklist.description, checklist.scheduledAt ?? null])
        : await db.query<{ id: string }>(`INSERT INTO checklists (id,workspace_id,name,description,scheduled_at,request_id,created_at,updated_at)
            VALUES ($1,$2,$3,$4,$5,$6,$7,now()) RETURNING id`,
          [checklist.id, workspaceId, checklist.name, checklist.description, checklist.scheduledAt ?? null, initialRequestId, checklist.createdAt])
      if (!result.rows[0]) throw new Error("Checklist not found")
      if (!await updateExistingChecklistStructure(db, current, checklist)) {
        await db.query("SELECT public.save_checklist_structure($1::uuid,$2::jsonb)", [checklist.id, JSON.stringify(toRpcStructure(checklist))])
      }
    }
    const saved = await loadOne(db, workspaceId, checklist.id)
    if (!saved) throw new Error("Saved checklist could not be reloaded")
    return saved
  } },
  delete: { permission: "can_delete", run: (context, value) => {
    const input = objectInput(value, ["id", "kind", "expectedUpdatedAt"])
    if (input.kind !== "template" && input.kind !== "instance") throw new PlatformInputError("Invalid checklist kind")
    const table = input.kind === "template" ? "checklist_templates" : "checklists"
    return deleteObservedRecord(context, input, table, "checklist")
  } },
  createFromTemplate: { permission: "can_create", run: async (context, value) => {
    const { db, workspaceId } = context
    const input = objectInput(value, ["templateId", "overrides"])
    const templateId = uuidField(input, "templateId")
    const overrides = objectInput(input.overrides, ["id", "name", "description", "scheduledAt", "requestId"])
    const requestId = optionalUuidField(overrides, "requestId")
    const id = optionalUuidField(overrides, "id") ?? (requestId ? randomUUID() : undefined)
    const scheduledAt = optionalStringField(overrides, "scheduledAt")
    if (id) {
      return withEntityCreationReceipt(context, { kind: "checklist-run", id }, async () => {
        if (await loadOne(db, workspaceId, id)) throw Object.assign(new Error("A checklist with this ID already exists."), { status: 409, code: "conflict" })
        const source = await loadTemplateSnapshot(db, workspaceId, templateId)
        if (!source) throw new Error("Checklist template not found")
        const checklist = copyChecklist(source, {
          id, kind: "instance", requestId,
          name: optionalStringField(overrides, "name") ?? source.name,
          description: optionalStringField(overrides, "description") ?? source.description,
          ...(scheduledAt ? { scheduledAt } : {}),
        })
        await operations.save.run(context, { checklist })
        return id
      }, async () => {
        const saved = await loadOne(db, workspaceId, id)
        return saved?.kind === "instance" ? saved.id : undefined
      })
    }
    const template = await db.query<{ id: string }>("SELECT id FROM checklist_templates WHERE workspace_id=$1 AND id=$2 FOR SHARE", [workspaceId, templateId])
    if (!template.rows[0]) throw new Error("Checklist template not found")
    const result = await db.query<{ id: string }>("SELECT public.create_checklist_from_template($1::uuid,$2::timestamptz,$3::text,$4::text) AS id",
      [templateId, scheduledAt ?? null, optionalStringField(overrides, "name") ?? null, optionalStringField(overrides, "description") ?? null])
    if (!result.rows[0]) throw new Error("Checklist template not found")
    return result.rows[0].id
  } },
  ...checklistAssignmentOperations,
  resetRun: { permission: "can_update", run: async (context, value) => {
    const input = objectInput(value, ["checklistId", "expectedUpdatedAt"])
    const checklistId = uuidField(input, "checklistId")
    const expectedUpdatedAt = stringField(input, "expectedUpdatedAt")
    if (!Number.isFinite(Date.parse(expectedUpdatedAt))) throw new PlatformInputError("Invalid expectedUpdatedAt")
    await lockRun(context, checklistId)
    const existing = await context.db.query<{ id: string; matches: boolean }>(`SELECT id,updated_at=$3::timestamptz AS matches
      FROM public.checklists WHERE workspace_id=$1 AND id=$2 FOR UPDATE`, [context.workspaceId, checklistId, expectedUpdatedAt])
    if (!existing.rows[0]) throw new Error("Checklist not found")
    if (!existing.rows[0].matches) throw Object.assign(new Error("This checklist changed elsewhere. Reload before resetting it."), { status: 409, code: "stale_checklist" })
    const deletePermission = await context.db.query<{ allowed: boolean }>("SELECT moc_private.current_user_can($1::uuid,'can_delete') AS allowed", [context.workspaceId])
    if (!deletePermission.rows[0]?.allowed) throw Object.assign(new Error("Insufficient permission"), { status: 403, code: "forbidden" })

    await context.db.query("UPDATE public.checklist_items SET checked=false WHERE checklist_id=$1 AND checked=true", [checklistId])
    const userIds = await clearRunAssignments(context, checklistId)
    const updated = await context.db.query("UPDATE public.checklists SET updated_at=now() WHERE id=$1 AND workspace_id=$2", [checklistId, context.workspaceId])
    if (updated.rowCount === 0) throw new Error("Checklist not found")
    const checklist = await loadOne(context.db, context.workspaceId, checklistId)
    if (!checklist) throw new Error("Checklist not found")
    return { checklist, userIds }
  } },
}
