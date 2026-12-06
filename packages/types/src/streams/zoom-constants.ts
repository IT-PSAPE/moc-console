import type { ZoomMeetingType, ZoomRecurrenceType } from "./zoom.js"

export const zoomMeetingTypeByProvider: Readonly<Record<number, ZoomMeetingType>> = {
  1: "instant", 2: "scheduled", 3: "recurring_no_fixed", 8: "recurring_fixed",
}

export const ZOOM_REQUIRED_SCOPES = ["meeting:read:list_meetings", "meeting:read:meeting", "meeting:write:meeting", "meeting:update:meeting", "meeting:delete:meeting", "user:read:user"] as const

export const zoomRecurrenceLabel: Record<ZoomRecurrenceType, string> = {
  none: "No repeat",
  daily: "Daily",
  weekly: "Weekly",
  monthly: "Monthly",
}
