import type { NotificationDestinationReviewPage, NotificationDestinationReviewResult } from '@moc/sdk/notification-settings'
import type { NotifyDestination } from '@moc/types/streams'
import { moc } from '@/lib/moc-client'

export function fetchNotificationDestinationReviews(workspaceId: string, cursor?: string): Promise<NotificationDestinationReviewPage> {
  return moc.notificationSettings.destinationReviews(workspaceId, cursor)
}

export function resumeNotificationDestinationReview(workspaceId: string, deliveryId: string, destination: NotifyDestination): Promise<NotificationDestinationReviewResult> {
  return moc.notificationSettings.resumeDestinationReview(workspaceId, deliveryId, destination)
}
