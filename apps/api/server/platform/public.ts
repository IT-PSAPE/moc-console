import type { PublicEquipmentKit } from "@moc/types/equipment";
import type { VenueRecurrence } from "@moc/types/venues";
import type { PlatformOperation } from "./context.js";
import { parseEquipmentQuantities } from "./equipment-quantities.js";
import { objectInput, optionalUuidField, PlatformInputError, stringField, uuidField } from "./input.js";

type WorkspaceInput = Record<string, unknown> & { workspaceId: string };

function workspaceInput(input: unknown, fields: readonly string[] = []): WorkspaceInput {
  const value = objectInput(input, ["workspaceId", ...fields]);
  return { ...value, workspaceId: uuidField(value, "workspaceId") };
}

function boundedText(input: Record<string, unknown>, key: string, maximum: number): string {
  const value = stringField(input, key);
  if ([...value].length > maximum) throw new PlatformInputError(`Invalid ${key}`);
  return value;
}

function textOrNull(input: Record<string, unknown>, key: string, maximum: number): string | null {
  const value = input[key];
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") throw new PlatformInputError(`Invalid ${key}`);
  if ([...value].length > maximum) throw new PlatformInputError(`Invalid ${key}`);
  return value;
}

function validIso(value: unknown, field: string): string {
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value))) throw new PlatformInputError(`Invalid ${field}`);
  return value;
}

function stringArray(value: unknown, field: string): string[] {
  if (!Array.isArray(value) || !value.every((item) => typeof item === "string")) throw new PlatformInputError(`Invalid ${field}`);
  return value;
}

function recurrenceValue(value: unknown): VenueRecurrence | null {
  if (value === null) return null;
  const input = objectInput(value, ["custom", "frequency", "interval", "weekdays", "end"]);
  if (input.custom === false && input.end === null) return null;
  if (input.custom !== true || !["day", "week", "month"].includes(String(input.frequency))) throw new PlatformInputError("Invalid recurrence");
  if (!Number.isInteger(input.interval) || Number(input.interval) < 1 || Number(input.interval) > 365) throw new PlatformInputError("Invalid recurrence");
  const weekdays = input.weekdays;
  if (!Array.isArray(weekdays) || weekdays.some((day) => !Number.isInteger(day) || Number(day) < 1 || Number(day) > 7)) throw new PlatformInputError("Invalid recurrence");
  if (new Set(weekdays).size !== weekdays.length || (input.frequency === "week" && weekdays.length === 0)) throw new PlatformInputError("Invalid recurrence");
  const end = objectInput(input.end, ["type", "date", "count"]);
  if (end.type === "year_end") return { custom: true, frequency: input.frequency as VenueRecurrence["frequency"], interval: Number(input.interval), weekdays, end: { type: "year_end" } };
  if (end.type === "date" && validCalendarDate(end.date)) {
    return { custom: true, frequency: input.frequency as VenueRecurrence["frequency"], interval: Number(input.interval), weekdays, end: { type: "date", date: end.date } };
  }
  if (end.type === "count" && Number.isInteger(end.count) && Number(end.count) >= 2 && Number(end.count) <= 366) {
    return { custom: true, frequency: input.frequency as VenueRecurrence["frequency"], interval: Number(input.interval), weekdays, end: { type: "count", count: Number(end.count) } };
  }
  throw new PlatformInputError("Invalid recurrence");
}

function validCalendarDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0, 10) === value;
}

function jsonRecord(value: unknown, errorMessage: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error(errorMessage);
  return value as Record<string, unknown>;
}

async function submitOnce(context: Parameters<PlatformOperation["run"]>[0], workspaceId: string, kind: "request" | "booking" | "venue", submissionId: string, data: Record<string, unknown>): Promise<Record<string, unknown>> {
  const result = await context.db.query<{ result: unknown }>(
    "SELECT public.public_submit_once($1::uuid, $2::text, $3::uuid, $4::jsonb) AS result",
    [workspaceId, kind, submissionId, data],
  );
  return jsonRecord(result.rows[0]?.result, "Submission returned an invalid receipt");
}

async function replayLegacyBookingReceipt(context: Parameters<PlatformOperation["run"]>[0], workspaceId: string, submissionId: string, data: Record<string, unknown>): Promise<Record<string, unknown>> {
  const result = await context.db.query<{ result: unknown }>(
    "SELECT public.public_replay_booking_receipt($1::uuid, $2::uuid, $3::jsonb) AS result",
    [workspaceId, submissionId, data],
  );
  if (result.rows[0]?.result === null) throw new PlatformInputError("Equipment is assigned by staff after submission.");
  return jsonRecord(result.rows[0]?.result, "Submission returned an invalid receipt");
}

async function listRequestCategories(context: Parameters<PlatformOperation["run"]>[0], raw: unknown): Promise<unknown> {
  const { workspaceId } = workspaceInput(raw);
  const result = await context.db.query<{ key: string; name: string; description: string | null }>(
    "SELECT key, name, description FROM public.public_list_request_categories($1::uuid)", [workspaceId],
  );
  return result.rows.map((row) => ({ value: row.key, label: row.name, description: row.description }));
}

async function listEquipmentKits(context: Parameters<PlatformOperation["run"]>[0], raw: unknown): Promise<PublicEquipmentKit[]> {
  const { workspaceId } = workspaceInput(raw);
  const result = await context.db.query<PublicEquipmentKit>(
    "SELECT id, name, quantities FROM public.public_list_equipment_kits($1::uuid)", [workspaceId],
  );
  return result.rows;
}

async function listVenues(context: Parameters<PlatformOperation["run"]>[0], raw: unknown): Promise<unknown> {
  const { workspaceId } = workspaceInput(raw);
  const result = await context.db.query<{ id: string; name: string; description: string | null }>(
    "SELECT id, name, description FROM public.public_list_venues($1::uuid)", [workspaceId],
  );
  return result.rows;
}

async function getVenueCatalog(context: Parameters<PlatformOperation["run"]>[0], raw: unknown): Promise<unknown> {
  const { workspaceId } = workspaceInput(raw);
  const result = await context.db.query<{ result: unknown }>(
    "SELECT public.public_venue_catalog($1::uuid) AS result", [workspaceId],
  );
  return jsonRecord(result.rows[0]?.result, "Venue catalog returned an invalid result");
}

async function listVenueEvents(context: Parameters<PlatformOperation["run"]>[0], raw: unknown): Promise<unknown> {
  const { workspaceId } = workspaceInput(raw);
  const result = await context.db.query<{ id: string; name: string; description: string | null }>(
    "SELECT id, name, description FROM public.public_list_venue_events($1::uuid)", [workspaceId],
  );
  return result.rows;
}

async function getVenueAvailability(context: Parameters<PlatformOperation["run"]>[0], raw: unknown): Promise<unknown> {
  const input = workspaceInput(raw, ["venueId", "date"]);
  const venueId = uuidField(input, "venueId");
  const date = stringField(input, "date");
  if (!validCalendarDate(date)) throw new PlatformInputError("Invalid date");
  const result = await context.db.query(
    "SELECT venue_id AS \"venueId\", venue_name AS \"venueName\", slot_start AS \"slotStart\", slot_end AS \"slotEnd\", available, time_zone AS \"timeZone\" FROM public.public_venue_availability($1::uuid, $2::date, $3::uuid)",
    [input.workspaceId, date, venueId],
  );
  return result.rows;
}

async function submitRequest(context: Parameters<PlatformOperation["run"]>[0], raw: unknown): Promise<unknown> {
  const input = workspaceInput(raw, ["data", "submissionId"]);
  const data = objectInput(input.data, ["title", "category", "dueDate", "requestedBy", "who", "what", "whenText", "whereText", "why", "how", "flow"]);
  const submissionId = optionalUuidField(input, "submissionId");
  const dueDate = validIso(data.dueDate, "due date");
  const values = [input.workspaceId, boundedText(data, "title", 120), boundedText(data, "category", 120), dueDate, boundedText(data, "requestedBy", 200), boundedText(data, "who", 4000), boundedText(data, "what", 4000), boundedText(data, "whenText", 4000), boundedText(data, "whereText", 4000), boundedText(data, "why", 4000), boundedText(data, "how", 4000), textOrNull(data, "flow", 10000)];
  if (submissionId) {
    const row = await submitOnce(context, input.workspaceId, "request", submissionId, { ...data, dueDate, flow: values[11] });
    return { id: row.id, trackingCode: row.tracking_code, title: row.title, detailsChanged: row.details_changed };
  }
  const result = await context.db.query<{ result: unknown }>(
    "SELECT public.public_submit_request($1::uuid, $2::text, $3::text, $4::timestamptz, $5::text, $6::text, $7::text, $8::text, $9::text, $10::text, $11::text, $12::text) AS result",
    values,
  );
  const row = jsonRecord(result.rows[0]?.result, "Request submission returned an invalid result");
  return { id: row.id, trackingCode: row.tracking_code };
}

async function submitBooking(context: Parameters<PlatformOperation["run"]>[0], raw: unknown): Promise<unknown> {
  const input = workspaceInput(raw, ["data", "submissionId"]);
  const submissionId = optionalUuidField(input, "submissionId");
  const data = objectInput(input.data, ["title", "equipmentIds", "bookedBy", "checkedOutAt", "expectedReturnAt", "requestedEquipment", "requestedEquipmentQuantities", "otherEquipment"]);
  const equipmentIds = data.equipmentIds === undefined ? [] : stringArray(data.equipmentIds, "equipmentIds");
  if (equipmentIds.length > 0 && !submissionId) throw new PlatformInputError("Equipment is assigned by staff after submission.");
  const requestedEquipment = stringArray(data.requestedEquipment, "requestedEquipment");
  if (requestedEquipment.length > 50 || requestedEquipment.some((label) => [...label].length > 120)) throw new PlatformInputError("Invalid requestedEquipment");
  const quantities = data.requestedEquipmentQuantities === undefined ? undefined : parseEquipmentQuantities(data.requestedEquipmentQuantities, requestedEquipment);
  if (quantities === null) throw new PlatformInputError("Invalid requestedEquipmentQuantities");
  const checkedOutAt = validIso(data.checkedOutAt, "checkedOutAt");
  const expectedReturnAt = validIso(data.expectedReturnAt, "expectedReturnAt");
  const title = boundedText(data, "title", 120);
  const bookedBy = boundedText(data, "bookedBy", 200);
  const otherEquipment = textOrNull(data, "otherEquipment", 1000);
  if (submissionId) {
    // Normalize an omitted list to the same empty list stored in earlier receipt hashes.
    const payload = { ...data, equipmentIds, checkedOutAt, expectedReturnAt, otherEquipment, ...(quantities ? { requestedEquipmentQuantities: quantities } : {}) };
    const row = equipmentIds.length > 0
      ? await replayLegacyBookingReceipt(context, input.workspaceId, submissionId, payload)
      : await submitOnce(context, input.workspaceId, "booking", submissionId, payload);
    return { bookingId: row.booking_id, trackingCode: row.tracking_code, title: row.title, detailsChanged: row.details_changed };
  }
  if (!requestedEquipment.some(label => label.trim()) && !otherEquipment?.trim()) throw new PlatformInputError("Choose equipment or describe other equipment.");
  const result = await context.db.query<{ result: unknown }>(
    "SELECT public.public_submit_booking_batch($1::uuid, $2::text, $3::uuid[], $4::text, $5::timestamptz, $6::timestamptz, $7::text[], $8::text, $9::jsonb) AS result",
    [input.workspaceId, title, equipmentIds, bookedBy, checkedOutAt, expectedReturnAt, requestedEquipment, otherEquipment, quantities ?? null],
  );
  const row = jsonRecord(result.rows[0]?.result, "Booking submission returned an invalid result");
  return { bookingId: row.booking_id, trackingCode: row.tracking_code, title: row.title };
}

async function submitVenueBooking(context: Parameters<PlatformOperation["run"]>[0], raw: unknown): Promise<unknown> {
  const input = workspaceInput(raw, ["data", "submissionId"]);
  const submissionId = optionalUuidField(input, "submissionId");
  const data = objectInput(input.data, ["venueId", "requestedBy", "slotStarts", "eventId", "eventOther", "recurrence"]);
  const venueId = uuidField(data, "venueId");
  const eventId = data.eventId === null ? null : uuidField(data, "eventId");
  const slotStarts = stringArray(data.slotStarts, "slotStarts").map((slot) => validIso(slot, "slotStarts"));
  const recurrence = recurrenceValue(data.recurrence ?? null);
  const values = [input.workspaceId, venueId, boundedText(data, "requestedBy", 200), slotStarts, eventId, textOrNull(data, "eventOther", 120), recurrence];
  if (submissionId) {
    const row = await submitOnce(context, input.workspaceId, "venue", submissionId, { ...data, venueId, slotStarts, eventId, eventOther: values[5], recurrence });
    return { id: row.id, trackingCode: row.tracking_code, title: row.title, startsAt: row.starts_at, endsAt: row.ends_at, detailsChanged: row.details_changed };
  }
  const result = await context.db.query<{ result: unknown }>(
    "SELECT public.public_submit_venue_booking($1::uuid, $2::uuid, $3::text, $4::timestamptz[], $5::uuid, $6::text, $7::jsonb) AS result",
    values,
  );
  const row = jsonRecord(result.rows[0]?.result, "Venue booking submission returned an invalid result");
  return { id: row.id, trackingCode: row.tracking_code, title: row.title, startsAt: row.starts_at, endsAt: row.ends_at };
}

export const operations: Record<string, PlatformOperation> = {
  listRequestCategories: { permission: "public", run: listRequestCategories },
  listEquipmentKits: { permission: "public", run: listEquipmentKits },
  listVenues: { permission: "public", run: listVenues },
  getVenueCatalog: { permission: "public", run: getVenueCatalog },
  listVenueEvents: { permission: "public", run: listVenueEvents },
  getVenueAvailability: { permission: "public", run: getVenueAvailability },
  submitRequest: { permission: "public", run: submitRequest },
  submitBooking: { permission: "public", run: submitBooking },
  submitVenueBooking: { permission: "public", run: submitVenueBooking },
};
