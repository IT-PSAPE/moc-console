import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { UpcomingScheduledMessage } from '@moc/sdk/overview'
import type { Venue, VenueEvent } from '@moc/types/venues'
import { useCurrentTime } from '@moc/ui/hooks/use-current-time'
import { getBrowserTimeZone } from '@moc/utils/browser-date-time'
import { useAuth } from '@/lib/auth-context'
import { useWorkspace } from '@/lib/workspace-context'
import { useWorkspaceResource } from '@/hooks/use-workspace-resource'
import { fetchVenues } from '@/data/fetch-venues'
import { fetchVenueEvents } from '@/data/fetch-venue-events'
import { useRequests } from '../requests/request-provider'
import { useEquipment } from '../equipment/equipment-provider'
import { useVenueBookings } from '../venues/venue-bookings-provider'
import { useStreams } from '../streams/streams-provider'
import { useUserPreferences } from '../preferences/user-preferences-provider'
import { defaultOverviewItemKinds, normalizeOverviewItemKinds, overviewItemOptions } from '../preferences/overview-item-options'
import { getOverviewAgendaGroups } from './overview-agenda'
import { getOverviewFilterKinds, updateOverviewFilterQuery } from './overview-filter-query'
import { getOverviewDateLabel, getOverviewGreeting } from './overview-presentation'
import { fetchUpcomingMessages } from './overview-service'
import { useOverviewQuote } from './use-overview-quote'

const emptyVenues: Venue[] = []
const emptyEvents: VenueEvent[] = []
const emptyMessages: UpcomingScheduledMessage[] = []

export function useOverview() {
  const { user, profile } = useAuth()
  const { currentWorkspaceId, role } = useWorkspace()
  const { state: preferences, actions: { retry: retryPreferences } } = useUserPreferences()
  const now = useCurrentTime()
  const quote = useOverviewQuote(currentWorkspaceId, now)
  const [searchParams, setSearchParams] = useSearchParams()
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [agendaRetryState, setAgendaRetryState] = useState<{ scope: string; pending: boolean } | null>(null)
  const filterTriggerRef = useRef<HTMLButtonElement | null>(null)
  const scope = `${user?.id ?? 'none'}:${currentWorkspaceId ?? 'none'}`
  const agendaRetrying = agendaRetryState?.scope === scope && agendaRetryState.pending
  const canReadMessages = role?.can_update === true
  const allowedKinds = useMemo(() => defaultOverviewItemKinds.filter((kind) => kind !== 'message' || canReadMessages), [canReadMessages])
  const { kinds, overridden } = useMemo(() => getOverviewFilterKinds(searchParams, scope, preferences.overviewItemKinds, allowedKinds), [searchParams, scope, preferences.overviewItemKinds, allowedKinds])
  const ready = !preferences.isLoading
  const showRequests = ready && kinds.includes('request')
  const showEquipment = ready && kinds.includes('equipment')
  const showVenues = ready && kinds.includes('venue')
  const showStreams = ready && kinds.includes('stream')
  const showMessages = ready && kinds.includes('message')
  const requests = useRequests()
  const equipment = useEquipment()
  const venues = useVenueBookings()
  const streams = useStreams()
  const { loadActiveRequests, retryActiveRequests, retryCategories } = requests.actions
  const { loadBookings, retryBookings } = equipment.actions
  const { loadBookings: loadVenueBookings, retryBookings: retryVenueBookings } = venues.actions
  const { loadStreams, loadZoomMeetings, retryStreams, retryZoomMeetings } = streams.actions
  const venueOptions = useWorkspaceResource({ workspaceId: currentWorkspaceId, resource: 'venues', fetcher: fetchVenues, emptyValue: emptyVenues, enabled: ready })
  const eventOptions = useWorkspaceResource({ workspaceId: currentWorkspaceId, resource: 'venue-events', fetcher: fetchVenueEvents, emptyValue: emptyEvents, enabled: ready })
  const messages = useWorkspaceResource({ workspaceId: currentWorkspaceId, resource: 'overview-messages', fetcher: fetchUpcomingMessages, emptyValue: emptyMessages, enabled: showMessages })
  useEffect(() => { if (ready) void loadActiveRequests() }, [ready, loadActiveRequests])
  useEffect(() => { if (ready) void loadBookings() }, [ready, loadBookings])
  useEffect(() => { if (ready) void loadVenueBookings() }, [ready, loadVenueBookings])
  useEffect(() => {
    if (showStreams) { void loadStreams(); void loadZoomMeetings() }
  }, [showStreams, loadStreams, loadZoomMeetings])
  const groups = useMemo(() => getOverviewAgendaGroups({
    work: { requests: requests.state.activeRequests, bookings: equipment.state.bookings, venueBookings: venues.state.bookings },
    streams: showStreams ? streams.state.streams : [], meetings: showStreams ? streams.state.zoomMeetings : [], messages: messages.data,
    kinds, now, timezone: getBrowserTimeZone(),
    options: {
      categories: requests.state.requestCategories.map((category) => ({ value: category.key, label: category.name })),
      venues: venueOptions.data.map((venue) => ({ value: venue.id, label: venue.name })),
      venueEvents: eventOptions.data.map((event) => ({ value: event.id, label: event.name })),
    },
  }), [requests.state.activeRequests, requests.state.requestCategories, equipment.state.bookings, venues.state.bookings, showStreams, streams.state.streams, streams.state.zoomMeetings, messages.data, kinds, now, venueOptions.data, eventOptions.data])
  const loading = preferences.isLoading || (showRequests && (requests.state.isInitialLoadingActive || requests.state.isInitialLoadingCategories)) || (showEquipment && equipment.state.isInitialLoadingBookings) || (showVenues && (venues.state.isInitialLoading || venueOptions.isInitialLoading || eventOptions.isInitialLoading)) || (showStreams && (streams.state.isInitialLoadingStreams || streams.state.isInitialLoadingZoomMeetings)) || messages.isInitialLoading
  const error = preferences.error ?? (showRequests ? requests.state.activeError ?? requests.state.categoriesError : null) ?? (showEquipment ? equipment.state.bookingsError : null) ?? (showVenues ? venues.state.error ?? venueOptions.error ?? eventOptions.error : null) ?? (showStreams ? streams.state.streamsError ?? streams.state.zoomMeetingsError : null) ?? (showMessages ? messages.error : null)
  const loadMessages = messages.load
  const venueOptionsError = venueOptions.error
  const loadVenueOptions = venueOptions.load
  const eventOptionsError = eventOptions.error
  const loadEventOptions = eventOptions.load
  const retryAgenda = useCallback(async () => {
    const retryScope = scope
    setAgendaRetryState({ scope: retryScope, pending: true })
    try {
      await Promise.all([
        ...(preferences.error ? [retryPreferences()] : []),
        ...(showRequests && requests.state.activeError ? [retryActiveRequests()] : []),
        ...(showRequests && requests.state.categoriesError ? [retryCategories()] : []),
        ...(showEquipment && equipment.state.bookingsError ? [retryBookings()] : []),
        ...(showVenues && venues.state.error ? [retryVenueBookings()] : []),
        ...(showVenues && venueOptionsError ? [loadVenueOptions(true)] : []),
        ...(showVenues && eventOptionsError ? [loadEventOptions(true)] : []),
        ...(showStreams && streams.state.streamsError ? [retryStreams()] : []),
        ...(showStreams && streams.state.zoomMeetingsError ? [retryZoomMeetings()] : []),
        ...(showMessages && messages.error ? [loadMessages(true)] : []),
      ])
    } finally {
      setAgendaRetryState(current => current?.scope === retryScope ? { scope: retryScope, pending: false } : current)
    }
  }, [scope, preferences.error, retryPreferences, showRequests, requests.state.activeError, retryActiveRequests, requests.state.categoriesError, retryCategories, showEquipment, equipment.state.bookingsError, retryBookings, showVenues, venues.state.error, retryVenueBookings, venueOptionsError, loadVenueOptions, eventOptionsError, loadEventOptions, showStreams, streams.state.streamsError, retryStreams, streams.state.zoomMeetingsError, retryZoomMeetings, showMessages, messages.error, loadMessages])
  function changeKinds(values: string[]): void {
    const next = normalizeOverviewItemKinds(values).filter((kind) => allowedKinds.includes(kind))
    setSearchParams(updateOverviewFilterQuery(searchParams, scope, next), { replace: true })
  }
  function resetKinds(): void { setSearchParams(updateOverviewFilterQuery(searchParams, scope, null), { replace: true }) }
  function openFilters(): void { setFiltersOpen(true) }
  const filterOptions = overviewItemOptions.filter((option) => allowedKinds.includes(option.value))
  return {
    state: { groups, kinds, filtersOpen, overridden, loading: loading || agendaRetrying, agendaRetrying, error, emptyTitle: kinds.length === 0 ? 'Choose what you want to see' : 'Nothing coming up', quoteError: quote.error, quoteLoading: quote.isLoading || quote.isRetrying, quoteRetrying: quote.isRetrying, quoteText: quote.quote?.text ?? null, quoteImageUrl: quote.imageUrl, attribution: quote.quote?.attribution, greeting: getOverviewGreeting(profile?.name, now), dateLabel: getOverviewDateLabel(now), filtersDisabled: preferences.isLoading },
    actions: { changeKinds, resetKinds, setFiltersOpen, openFilters, retryAgenda, retryQuote: quote.retry, hideQuoteImage: quote.hideImage },
    meta: { filterOptions, filterTriggerRef },
  }
}
