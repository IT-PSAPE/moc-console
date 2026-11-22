import { useEffect, useMemo } from 'react'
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
    const { role } = useWorkspace()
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

    return { records, destinations, actions }
}
