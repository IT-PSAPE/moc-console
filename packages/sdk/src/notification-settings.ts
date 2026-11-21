import type { NotifyDestination } from "@moc/types"
import type { DateFormatPreset, MessageType, NotificationEventKey, TemplateScope } from "@moc/notifications"
import type { MocTransport } from "./transport"

export type NotificationSettings = {
  workspaceId: string
  autoArchiveCompletedRequestsDays: number
  autoArchiveReturnedBookingsDays: number
  timezone: string
  dateFormat: DateFormatPreset
}

export type AutoArchiveDaysUpdate = { completedRequestsDays?: number; returnedBookingsDays?: number }
export type MessageFormatUpdate = { timezone?: string; dateFormat?: DateFormatPreset }

export type NotificationTemplate = {
  id: string
  workspaceId: string
  scope: TemplateScope
  messageType: MessageType
  body: string
  createdAt: string
  updatedAt: string
}

export type NotificationRoute = {
  id: string
  workspaceId: string
  eventType: NotificationEventKey
  groupChatId: string | null
  threadId: number | null
  userId: string | null
  enabled: boolean
  createdAt: string
  updatedAt: string
}

export type TelegramGroupTopic = { threadId: number; name: string; closed: boolean }
export type TelegramGroup = {
  chatId: string
  title: string
  type: string
  isForum: boolean
  active: boolean
  workspaceId: string
  addedAt: string
  removedAt: string | null
  topics: TelegramGroupTopic[]
}

export type NotificationDestinationReviewItem = {
  id: string
  eventType: string | null
  entityType: string | null
  entityId: string | null
  title: string
  groupChatId: string
  threadId: number | null
  destinationLabel: string
  reason: string
  createdAt: string
  attemptCount: number
  canResume: boolean
  blockedReason: string | null
  alreadySent: boolean
}
export type NotificationDestinationReviewPage = { items: NotificationDestinationReviewItem[]; nextCursor: string | null }
export type NotificationDestinationReviewResult = { id: string; status: "pending" | "sent" | "failed" }

export function createNotificationSettingsClient(transport: MocTransport) {
  return {
    destinationReviews: (workspaceId: string, cursor?: string) =>
      transport.call<NotificationDestinationReviewPage>("notification-settings", "destinationReviews", { cursor }, workspaceId),
    resumeDestinationReview: (workspaceId: string, deliveryId: string, destination: NotifyDestination) =>
      transport.call<NotificationDestinationReviewResult>("notification-settings", "resumeDestinationReview", { deliveryId, ...destination }, workspaceId),
    get: (workspaceId: string) => transport.call<NotificationSettings>("notification-settings", "get", undefined, workspaceId),
    updateAutoArchiveDays: (workspaceId: string, updates: AutoArchiveDaysUpdate) =>
      transport.call<NotificationSettings>("notification-settings", "updateAutoArchiveDays", updates, workspaceId),
    updateMessageFormat: (workspaceId: string, updates: MessageFormatUpdate) =>
      transport.call<NotificationSettings>("notification-settings", "updateMessageFormat", updates, workspaceId),
    templates: (workspaceId: string) => transport.call<NotificationTemplate[]>("notification-settings", "templates", undefined, workspaceId),
    upsertTemplate: (workspaceId: string, scope: TemplateScope, messageType: MessageType, body: string) =>
      transport.call<NotificationTemplate>("notification-settings", "upsertTemplate", { scope, messageType, body }, workspaceId),
    deleteTemplate: (workspaceId: string, scope: TemplateScope, messageType: MessageType) =>
      transport.call<void>("notification-settings", "deleteTemplate", { scope, messageType }, workspaceId),
    routes: (workspaceId: string) => transport.call<NotificationRoute[]>("notification-settings", "routes", undefined, workspaceId),
    routesForTarget: (workspaceId: string, groupChatId: string, threadId: number | null) =>
      transport.call<NotificationRoute[]>("notification-settings", "routesForTarget", { groupChatId, threadId }, workspaceId),
    routesForUser: (workspaceId: string, userId: string) =>
      transport.call<NotificationRoute[]>("notification-settings", "routesForUser", { userId }, workspaceId),
    createRoute: (workspaceId: string, eventType: NotificationEventKey, groupChatId: string, threadId: number | null) =>
      transport.call<NotificationRoute>("notification-settings", "createRoute", { eventType, groupChatId, threadId }, workspaceId),
    createUserRoute: (workspaceId: string, eventType: NotificationEventKey, userId: string) =>
      transport.call<NotificationRoute>("notification-settings", "createUserRoute", { eventType, userId }, workspaceId),
    deleteRoute: (workspaceId: string, id: string) => transport.call<void>("notification-settings", "deleteRoute", { id }, workspaceId),
    setRouteEnabled: (workspaceId: string, id: string, enabled: boolean) =>
      transport.call<void>("notification-settings", "setRouteEnabled", { id, enabled }, workspaceId),
    telegramGroups: (workspaceId: string) => transport.call<TelegramGroup[]>("notification-settings", "telegramGroups", undefined, workspaceId),
    setTelegramGroupActive: (workspaceId: string, chatId: string, active: boolean) =>
      transport.call<void>("notification-settings", "setTelegramGroupActive", { chatId, active }, workspaceId),
  }
}
