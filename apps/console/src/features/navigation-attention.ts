import { routes } from '@/screens/console-routes'
import type { WorkAttentionCounts } from './schedule/work-attention-counts'
import type { NavigationSection } from './navigation-sections'

export type NavigationAttention = { sections: Partial<Record<NavigationSection, number>>; routes: Record<string, number> }

/** The badge count for an item and an accessible description of it (for example `3 need attention`); the item's name stays its title. */
export type NavigationAttentionBadge = { count: number; description: string | undefined }

export function getNavigationAttention(counts: WorkAttentionCounts): NavigationAttention {
  return {
    sections: { work: counts.total },
    routes: { [routes.requests]: counts.requests, [routes.bookings]: counts.bookings, [routes.venues]: counts.venueBookings },
  }
}

export function getNavigationAttentionBadge(count = 0): NavigationAttentionBadge {
  return { count, description: count > 0 ? `${count} ${count === 1 ? 'needs' : 'need'} attention` : undefined }
}
