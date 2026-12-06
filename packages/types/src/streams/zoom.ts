export type ZoomMeetingType = "instant" | "scheduled" | "recurring_no_fixed" | "recurring_fixed"
export type ZoomRecurrenceType = "none" | "daily" | "weekly" | "monthly"
export type ZoomConnectionStatus = "active" | "reauth_required"

/** Whitelisted Zoom recurrence policy; zero end_times explicitly means no end. */
export type ZoomRecurrenceRule = {
  type: 1 | 2 | 3
  repeat_interval?: number
  weekly_days?: string
  monthly_day?: number
  monthly_week?: number
  monthly_week_day?: number
  end_times?: number
  end_date_time?: string
}
export type ZoomProviderOccurrence = { occurrenceId: string; startTime: string; duration: number; status: string }
export type ZoomProviderMeeting = {
  id: number
  topic?: string
  agenda?: string
  type?: number
  start_time?: string | null
  duration?: number
  timezone?: string
  join_url?: string | null
  password?: string | null
  recurrence?: ZoomRecurrenceRule | null
  occurrences?: Array<{ occurrence_id: string | number; start_time: string; duration?: number; status?: string }>
  settings?: { waiting_room?: boolean; mute_upon_entry?: boolean; continuous_meeting_chat?: { enable?: boolean } }
}

export type ZoomConnection = {
  generation: string
  id: string
  workspaceId: string
  zoomUserId: string
  email: string
  displayName: string
  connectedBy: string
  createdAt: string
  status: ZoomConnectionStatus
}

export type ZoomMeeting = {
  /** Explicit origin request; records may also exist independently. */
  requestId?: string | null;
  id: string
  workspaceId: string
  zoomMeetingId: number
  topic: string
  description: string
  meetingType: ZoomMeetingType
  startTime: string | null
  duration: number
  timezone: string
  joinUrl: string | null
  password: string | null
  recurrenceType: ZoomRecurrenceType
  recurrenceInterval: number | null
  recurrenceDays: string | null
  recurrenceRule?: ZoomRecurrenceRule | null
  providerOccurrences?: ZoomProviderOccurrence[] | null
  providerDetailsVerified?: boolean
  reconciliationWarning?: string | null
  waitingRoom: boolean
  muteOnEntry: boolean
  continuousChat: boolean
  createdBy: string
  createdAt: string
  updatedAt: string
}
