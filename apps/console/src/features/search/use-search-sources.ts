import { useCallback, useEffect, useMemo, useState } from 'react'
import { canCreateYouTubeStreams } from '@/data/youtube-broadcast-reconciliation'
import { canCreateZoomMeetings } from '@/data/zoom-meeting-reconciliation'
import { useChecklists } from '@/features/checklists/checklists-provider'
import { useEquipment } from '@/features/equipment/equipment-provider'
import { useRequests } from '@/features/requests/request-provider'
import { useScheduledMessageAccess } from '@/features/scheduled-messages/use-scheduled-message-access'
import { useStreams } from '@/features/streams/streams-provider'
import { useNavigationAccess } from '@/features/use-navigation-access'
import { useVenueBookings } from '@/features/venues/venue-bookings-provider'
import { useWorkspace } from '@/lib/workspace-context'
import { createActionResults, destinationResults } from './search-destinations'
import { bookingResults, checklistResults, equipmentResults, meetingResults, requestResults, streamResults, venueBookingResults } from './search-results'

/**
 * Everything the menu can search, read from the collections the app already holds.
 * Mounting it asks each provider to load only what it does not have fresh, through
 * the same requests the collection pages make.
 */
export function useSearchSources() {
    const [retryState, setRetryState] = useState<{ workspaceId: string | null; pending: boolean }>({ workspaceId: null, pending: false })
    const { currentWorkspaceId, role } = useWorkspace()
    const canManageScheduledMessages = useScheduledMessageAccess()
    const access = useNavigationAccess(canManageScheduledMessages)
    const { state: requestState, actions: requestActions } = useRequests()
    const { state: equipmentState, actions: equipmentActions } = useEquipment()
    const { state: checklistState, actions: checklistActions } = useChecklists()
    const { state: venueState, actions: venueActions } = useVenueBookings()
    const { state: streamState, actions: streamActions } = useStreams()
    const { loadActiveRequests } = requestActions
    const { loadEquipment, loadBookings } = equipmentActions
    const { loadChecklists } = checklistActions
    const { loadBookings: loadVenueBookings } = venueActions
    const { loadStreams, loadZoomMeetings, loadYouTubeConnection, loadZoomConnection } = streamActions

    const isRetrying = retryState.pending && retryState.workspaceId === currentWorkspaceId
    const isLoading = isRetrying || requestState.isInitialLoadingActive || requestState.isInitialLoadingCategories
        || equipmentState.isInitialLoadingEquipment || equipmentState.isInitialLoadingBookings
        || checklistState.isInitialLoadingChecklists || venueState.isInitialLoading
        || streamState.isInitialLoadingStreams || streamState.isInitialLoadingZoomMeetings
        || streamState.isInitialLoadingConnection || streamState.isInitialLoadingZoomConnection
    const hasError = Boolean(requestState.activeError || requestState.categoriesError
        || equipmentState.equipmentError || equipmentState.bookingsError
        || checklistState.checklistsError || venueState.error
        || streamState.streamsError || streamState.zoomMeetingsError
        || streamState.youtubeConnectionError || streamState.zoomConnectionError)

    useEffect(() => {
        void loadActiveRequests()
        void loadEquipment()
        void loadBookings()
        void loadChecklists()
        void loadVenueBookings()
        void loadStreams()
        void loadZoomMeetings()
        void loadYouTubeConnection()
        void loadZoomConnection()
    }, [loadActiveRequests, loadEquipment, loadBookings, loadChecklists, loadVenueBookings, loadStreams, loadZoomMeetings, loadYouTubeConnection, loadZoomConnection])

    const retry = useCallback(async () => {
        const retryWorkspaceId = currentWorkspaceId
        setRetryState({ workspaceId: retryWorkspaceId, pending: true })
        try {
            await Promise.all([
                ...(requestState.activeError ? [requestActions.retryActiveRequests()] : []),
                ...(requestState.categoriesError ? [requestActions.retryCategories()] : []),
                ...(equipmentState.equipmentError ? [equipmentActions.retryEquipment()] : []),
                ...(equipmentState.bookingsError ? [equipmentActions.retryBookings()] : []),
                ...(checklistState.checklistsError ? [checklistActions.retryChecklists()] : []),
                ...(venueState.error ? [venueActions.retryBookings()] : []),
                ...(streamState.streamsError ? [streamActions.retryStreams()] : []),
                ...(streamState.zoomMeetingsError ? [streamActions.retryZoomMeetings()] : []),
                ...(streamState.youtubeConnectionError ? [streamActions.retryYouTubeConnection()] : []),
                ...(streamState.zoomConnectionError ? [streamActions.retryZoomConnection()] : []),
            ])
        } finally {
            setRetryState(current => current.workspaceId === retryWorkspaceId ? { workspaceId: retryWorkspaceId, pending: false } : current)
        }
    }, [currentWorkspaceId, requestActions, requestState.activeError, requestState.categoriesError, equipmentActions, equipmentState.bookingsError, equipmentState.equipmentError, checklistActions, checklistState.checklistsError, venueActions, venueState.error, streamActions, streamState.streamsError, streamState.zoomMeetingsError, streamState.youtubeConnectionError, streamState.zoomConnectionError])

    const records = useMemo(() => [
        { value: 'Requests', items: requestResults(requestState.allRequests) },
        { value: 'Equipment bookings', items: bookingResults(equipmentState.bookings) },
        { value: 'Venue bookings', items: venueBookingResults(venueState.bookings) },
        { value: 'Equipment', items: equipmentResults(equipmentState.equipment) },
        { value: 'Checklists', items: checklistResults(checklistState.checklists) },
        { value: 'Streams', items: streamResults(streamState.streams) },
        { value: 'Meetings', items: meetingResults(streamState.zoomMeetings) },
    ], [requestState.allRequests, equipmentState.bookings, equipmentState.equipment, venueState.bookings, checklistState.checklists, streamState.streams, streamState.zoomMeetings])

    const destinations = useMemo(() => destinationResults(access), [access])
    const actions = useMemo(() => createActionResults({
        canCreate: role?.can_create === true,
        canCreateStream: canCreateYouTubeStreams(role) && streamState.youtubeConnection !== null && streamState.youtubeConnection.status !== 'reauth_required',
        canCreateMeeting: canCreateZoomMeetings(role) && streamState.zoomConnection !== null && streamState.zoomConnection.status !== 'reauth_required',
        canManageQuotes: access.canManageQuotes,
        canManageScheduledMessages: access.canManageScheduledMessages,
    }), [role, access, streamState.youtubeConnection, streamState.zoomConnection])

    return { records, destinations, actions, isLoading, hasError, retry }
}
