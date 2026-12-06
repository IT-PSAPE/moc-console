import { deleteObservedRecord } from "./observed-delete.js"
import { setRecordRequest } from "./record-request.js"
import type { Booking, BookingFulfillmentLine, BookingItem, BookingStatus } from "@moc/types/equipment/booking"
import type { EquipmentCategory } from "@moc/types/equipment/category"
import type { PlatformOperation } from "./context.js"
import { objectInput, PlatformInputError, stringField, timestampField, uuidField } from "./input.js"

type BookingRow = {
  id: string
  request_id?: string | null
  tracking_code: string
  title: string
  booked_by: string
  checked_out_at: string
  actual_checked_out_at: string | null
  expected_return_at: string
  returned_at: string | null
  status: BookingStatus
  requested_equipment?: string[] | null
  requested_equipment_quantities?: Record<string, number> | null
  other_equipment?: string | null
  handover_shortages?: BookingFulfillmentLine[] | null
  created_at: string
  updated_at?: string
  items: Array<{ id: string; equipment_id: string; name: string | null; serial_number: string | null; category: EquipmentCategory | null; thumbnail_url: string | null; substitution?: string | null; unavailable_for_checkout?: boolean }> | null
}

const statuses: readonly BookingStatus[] = ["booked", "checked_out", "returned", "archived"]
const SELECT = `b.id, b.request_id, b.tracking_code, b.title, b.booked_by, to_char(b.checked_out_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS checked_out_at,
  to_char(b.actual_checked_out_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS actual_checked_out_at,
  to_char(b.expected_return_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS expected_return_at,
  to_char(b.returned_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS returned_at,
  b.status, b.created_at::text, to_char(b.updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at,
  b.requested_equipment, b.requested_equipment_quantities, b.other_equipment, b.handover_shortages,
  COALESCE((SELECT jsonb_agg(jsonb_build_object('id', bi.id, 'equipment_id', bi.equipment_id, 'name', e.name, 'serial_number', e.serial_number, 'category', e.category, 'thumbnail_url', e.thumbnail_url,
    'substitution', bi.substitution, 'unavailable_for_checkout', e.status = 'maintenance') ORDER BY e.name)
    FROM public.booking_items bi JOIN public.equipment e ON e.id=bi.equipment_id
    WHERE bi.booking_id=b.id AND e.workspace_id=b.workspace_id), '[]'::jsonb) AS items`

function duration(row: BookingRow): string {
  const start = new Date((row.returned_at && row.actual_checked_out_at) || row.checked_out_at).getTime()
  const end = new Date(row.returned_at ?? row.expected_return_at).getTime()
  const hours = Math.round(Math.max(end - start, 0) / 3_600_000)
  if (hours >= 24) {
    const days = Math.round(hours / 24)
    return `${days} ${days === 1 ? "day" : "days"}`
  }
  const count = Math.max(hours, 1)
  return `${count} ${count === 1 ? "hour" : "hours"}`
}

function mapBooking(row: BookingRow): Booking {
  const items: BookingItem[] = (row.items ?? []).map((item) => ({
    id: item.id,
    equipmentId: item.equipment_id,
    equipmentName: item.name ?? "Unknown equipment",
    ...(item.serial_number ? { serialNumber: item.serial_number } : {}),
    equipmentCategory: item.category ?? "accessory",
    equipmentThumbnail: item.thumbnail_url,
    ...(item.substitution != null ? { substitution: item.substitution } : {}),
    ...(item.unavailable_for_checkout ? { unavailableForCheckout: true } : {}),
  }))
  return {
    id: row.id,
    requestId: row.request_id ?? null,
    trackingCode: row.tracking_code,
    title: row.title,
    bookedBy: row.booked_by,
    checkedOutDate: row.checked_out_at,
    actualCheckedOutAt: row.actual_checked_out_at,
    expectedReturnAt: row.expected_return_at,
    returnedDate: row.returned_at,
    duration: duration(row),
    status: row.status,
    requestedEquipment: row.requested_equipment ?? [],
    requestedEquipmentQuantities: row.requested_equipment_quantities ?? {},
    otherEquipment: row.other_equipment ?? null,
    ...(row.handover_shortages ? { handoverShortages: row.handover_shortages } : {}),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    items,
  }
}

async function getBooking(context: Parameters<PlatformOperation["run"]>[0], id: string): Promise<Booking | null> {
  const result = await context.db.query<BookingRow>(`SELECT ${SELECT} FROM public.bookings b WHERE b.workspace_id=$1 AND b.id=$2`, [context.workspaceId, id])
  return result.rows[0] ? mapBooking(result.rows[0]) : null
}

function notFound(): Error {
  const error = new Error("Booking not found") as Error & { status: number; code: string }
  error.status = 404
  error.code = "not_found"
  return error
}

function conflict(): Error {
  return Object.assign(new Error("This booking changed elsewhere. Review the latest details before trying again."), { status: 409, code: "stale_booking" })
}

function parseShortages(value: unknown): BookingFulfillmentLine[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > 101) throw new PlatformInputError("Review the missing equipment before checkout.")
  return value.map((line) => {
    const { target, requested, allocated } = objectInput(line, ["target", "requested", "allocated"])
    if (typeof target !== "string" || target.length > 240 || typeof requested !== "number" || typeof allocated !== "number"
        || !Number.isSafeInteger(requested) || !Number.isSafeInteger(allocated) || allocated < 0 || requested <= allocated || requested > 99) {
      throw new PlatformInputError("Invalid handover quantity")
    }
    return { target, requested, allocated }
  })
}

async function updateFulfillment(context: Parameters<PlatformOperation["run"]>[0], id: string, sql: string, params: unknown[]): Promise<Booking> {
  try {
    await context.db.query(sql, [context.workspaceId, id, ...params])
  } catch (error) {
    if (error !== null && typeof error === "object" && "code" in error && error.code === "P0002") throw notFound()
    throw error
  }
  const updated = await getBooking(context, id)
  if (!updated) throw notFound()
  return updated
}

export const operations: Record<string, PlatformOperation> = {
  approvePartialCheckout: {
    permission: "can_update",
    run(context, input) {
      const record = objectInput(input, ["id", "expectedUpdatedAt", "shortages"])
      return updateFulfillment(context, uuidField(record, "id"), "SELECT public.approve_partial_booking_checkout($1::uuid,$2::uuid,$3::timestamptz,$4::jsonb)",
        [timestampField(record, "expectedUpdatedAt"), JSON.stringify(parseShortages(record.shortages))])
    },
  },
  setSubstitution: {
    permission: "can_update",
    run(context, input) {
      const record = objectInput(input, ["id", "itemId", "target", "expectedUpdatedAt"])
      const target = record.target === null ? null : stringField(record, "target")
      if (target !== null && target.length > 240) throw new PlatformInputError("Choose an item from the equipment request.")
      return updateFulfillment(context, uuidField(record, "id"), "SELECT public.set_booking_substitution($1::uuid,$2::uuid,$3::uuid,$4::text,$5::timestamptz)",
        [uuidField(record, "itemId"), target, timestampField(record, "expectedUpdatedAt")])
    },
  },
  setEquipment: {
    permission: "can_update",
    async run(context, input) {
      const record = objectInput(input, ["id", "equipmentIds", "expectedEquipmentIds"])
      const id = uuidField(record, "id")
      function equipmentIds(value: unknown): string[] {
        if (!Array.isArray(value) || value.length > 100 || new Set(value).size !== value.length) throw new PlatformInputError("Choose valid equipment")
        return value.map((equipmentId) => uuidField({ equipmentId }, "equipmentId"))
      }
      return updateFulfillment(context, id, "SELECT public.set_booking_equipment($1::uuid,$2::uuid,$3::uuid[],$4::uuid[])",
        [equipmentIds(record.equipmentIds), equipmentIds(record.expectedEquipmentIds)])
    },
  },
  setRequest: {
    permission: "can_update",
    async run(context, input) {
      await setRecordRequest(context, "bookings", input);
      return null;
    },
  },
  list: {
    permission: "can_read",
    async run(context) {
      const result = await context.db.query<BookingRow>(`SELECT ${SELECT} FROM public.bookings b WHERE b.workspace_id=$1 ORDER BY b.checked_out_at DESC`, [context.workspaceId])
      return result.rows.map(mapBooking)
    },
  },
  getById: {
    permission: "can_read",
    async run(context, input) {
      const { id } = objectInput(input, ["id"])
      return await getBooking(context, uuidField({ id }, "id"))
    },
  },
  listByEquipmentId: {
    permission: "can_read",
    async run(context, input) {
      const { equipmentId } = objectInput(input, ["equipmentId"])
      const id = uuidField({ equipmentId }, "equipmentId")
      const result = await context.db.query<BookingRow>(
        `SELECT ${SELECT} FROM public.bookings b WHERE b.workspace_id=$1 AND EXISTS (
           SELECT 1 FROM public.booking_items bi JOIN public.equipment e ON e.id=bi.equipment_id
           WHERE bi.booking_id=b.id AND bi.equipment_id=$2 AND e.workspace_id=$1)
         ORDER BY b.checked_out_at DESC`,
        [context.workspaceId, id],
      )
      return result.rows.map(mapBooking)
    },
  },
  update: {
    permission: "can_update",
    async run(context, input) {
      const { booking: source } = objectInput(input, ["booking"])
      const record = objectInput(source, ["id", "bookedBy", "checkedOutDate", "actualCheckedOutAt", "expectedReturnAt", "returnedDate", "status", "duration", "trackingCode", "title", "items", "createdAt", "updatedAt", "requestId", "requestedEquipment", "requestedEquipmentQuantities", "otherEquipment", "handoverShortages"])
      const id = uuidField(record, "id")
      const status = stringField(record, "status") as BookingStatus
      if (!statuses.includes(status)) throw new PlatformInputError("Invalid booking status")
      const bookedBy = stringField(record, "bookedBy")
      const checkedOutAt = timestampField(record, "checkedOutDate")
      const expectedReturnAt = timestampField(record, "expectedReturnAt")
      const returnedAt = record.returnedDate == null ? null : timestampField(record, "returnedDate")
      const updatedAt = timestampField(record, "updatedAt")
      const result = await context.db.query(
        `UPDATE public.bookings SET booked_by=$3,
          checked_out_at=$4::timestamptz,
          expected_return_at=$5::timestamptz,
          returned_at=$6::timestamptz, status=$7 WHERE workspace_id=$1 AND id=$2 AND updated_at=$8::timestamptz`,
        [context.workspaceId, id, bookedBy, checkedOutAt, expectedReturnAt, returnedAt, status, updatedAt],
      )
      if (result.rowCount === 0) {
        const existing = await getBooking(context, id)
        if (!existing) throw notFound()
        throw conflict()
      }
      const updated = await getBooking(context, id)
      if (!updated) throw notFound()
      return updated
    },
  },
  updateStatus: {
    permission: "can_update",
    async run(context, input) {
      const record = objectInput(input, ["id", "status", "expectedUpdatedAt"])
      const id = uuidField(record, "id")
      const status = stringField(record, "status") as BookingStatus
      if (!statuses.includes(status)) throw new PlatformInputError("Invalid booking status")
      const expectedUpdatedAt = timestampField(record, "expectedUpdatedAt")
      const { rows: [current] } = await context.db.query<{ status: BookingStatus; matches_version: boolean }>(
        "SELECT status, updated_at=$3::timestamptz AS matches_version FROM public.bookings WHERE workspace_id=$1 AND id=$2 FOR UPDATE",
        [context.workspaceId, id, expectedUpdatedAt],
      )
      if (!current) throw notFound()
      if (!current.matches_version) throw conflict()
      if (current.status !== status) await context.db.query(
        `UPDATE public.bookings SET status=$3::public.booking_status,
           returned_at=CASE WHEN $3::public.booking_status='returned' THEN clock_timestamp() ELSE returned_at END
         WHERE workspace_id=$1 AND id=$2`,
        [context.workspaceId, id, status],
      )
      const updated = await getBooking(context, id)
      if (!updated) throw notFound()
      return updated
    },
  },
  delete: {
    permission: "can_delete",
    run: (context, value) => deleteObservedRecord(context, objectInput(value, ["id", "expectedUpdatedAt"]), "bookings", "booking"),
  },
}
