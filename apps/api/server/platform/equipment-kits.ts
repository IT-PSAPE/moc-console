import { BOOKABLE_EQUIPMENT, type EquipmentKit, type PublicEquipmentKit } from "@moc/types/equipment"
import type { PlatformContext, PlatformOperation } from "./context.js"
import { withEntityCreationReceipt } from "./entity-creation-receipt.js"
import { parseEquipmentQuantities } from "./equipment-quantities.js"
import { objectInput, PlatformInputError, stringField, timestampField, uuidField } from "./input.js"
import { deleteObservedRecord } from "./observed-delete.js"

const kitColumns = `id, name, quantities,
  to_char(updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "updatedAt"`
const kitFields = ["id", "name", "quantities", "updatedAt"]

function readKit(record: Record<string, unknown>): PublicEquipmentKit {
  const name = stringField(record, "name").trim()
  if (!name || [...name].length > 120) throw new PlatformInputError("Enter a kit name of up to 120 characters.")
  const quantities = parseEquipmentQuantities(record.quantities, BOOKABLE_EQUIPMENT)
  if (!quantities || Object.keys(quantities).length === 0) {
    throw new PlatformInputError("Choose at least one item and enter a whole quantity between 1 and 99.")
  }
  return { id: uuidField(record, "id"), name, quantities }
}

async function findKit(context: PlatformContext, id: string): Promise<EquipmentKit | undefined> {
  const result = await context.db.query<EquipmentKit>(
    `SELECT ${kitColumns} FROM public.equipment_kits WHERE workspace_id=$1 AND id=$2`,
    [context.workspaceId, id],
  )
  return result.rows[0]
}

async function saveKit(write: () => Promise<EquipmentKit>): Promise<EquipmentKit> {
  try {
    return await write()
  } catch (error) {
    if (error && typeof error === "object" && "constraint" in error && error.constraint === "equipment_kits_workspace_name") {
      throw Object.assign(new Error("A kit with that name already exists."), { status: 409, code: "duplicate_equipment_kit" })
    }
    throw error
  }
}

export const operations: Record<string, PlatformOperation> = {
  list: {
    permission: "can_read",
    async run(context) {
      const result = await context.db.query<EquipmentKit>(
        `SELECT ${kitColumns} FROM public.equipment_kits WHERE workspace_id=$1 ORDER BY lower(name), id`,
        [context.workspaceId],
      )
      return result.rows
    },
  },
  create: {
    permission: "can_create",
    async run(context, input) {
      const kit = readKit(objectInput(input, kitFields))
      return withEntityCreationReceipt(context, { kind: "equipment-kit", id: kit.id }, () => saveKit(async () => {
        const result = await context.db.query<EquipmentKit>(
          `INSERT INTO public.equipment_kits (workspace_id, id, name, quantities)
           VALUES ($1, $2, $3, $4::jsonb) RETURNING ${kitColumns}`,
          [context.workspaceId, kit.id, kit.name, kit.quantities],
        )
        return result.rows[0]
      }), () => findKit(context, kit.id))
    },
  },
  update: {
    permission: "can_update",
    async run(context, input) {
      const record = objectInput(input, kitFields)
      const kit = readKit(record)
      const updatedAt = timestampField(record, "updatedAt")
      return saveKit(async () => {
        const result = await context.db.query<EquipmentKit>(
          `UPDATE public.equipment_kits SET name=$3, quantities=$4::jsonb
           WHERE workspace_id=$1 AND id=$2 AND updated_at=$5::timestamptz RETURNING ${kitColumns}`,
          [context.workspaceId, kit.id, kit.name, kit.quantities, updatedAt],
        )
        if (result.rows[0]) return result.rows[0]
        const latest = await findKit(context, kit.id)
        if (!latest) throw Object.assign(new Error("This kit was removed."), { status: 404, code: "not_found" })
        if (latest.name === kit.name && BOOKABLE_EQUIPMENT.every(label => latest.quantities[label] === kit.quantities[label])) return latest
        throw Object.assign(new Error("This kit changed elsewhere. Open the latest kit before saving again."), { status: 409, code: "stale_equipment_kit" })
      })
    },
  },
  delete: {
    permission: "can_delete",
    run: (context, input) => deleteObservedRecord(context, objectInput(input, ["id", "expectedUpdatedAt"]), "equipment_kits", "equipment kit"),
  },
}
