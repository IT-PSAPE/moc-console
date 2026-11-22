import { Chat as Message, Gear as Settings, ListChecks as TaskList, Megaphone, MapPin, Quotes as Quote, Broadcast as AntennaSignal, VideoCamera } from '@moc/ui/icons'
import { routes } from '@/screens/console-routes'
import { navigationDestinations, navigationSections, type NavigationAccess } from '@/features/navigation-sections'
import type { SearchResult } from './search-types'

export type SearchCreatePermissions = {
    canCreate: boolean
    canCreateStream: boolean
    canCreateMeeting: boolean
    canManageQuotes: boolean
    canManageScheduledMessages: boolean
}

/** Every destination the navigation lists for this member, plus Settings, in navigation order. */
export function destinationResults(access: NavigationAccess): SearchResult[] {
    const sectionEntries = navigationSections.flatMap(section => section.route ? [{ title: section.title, route: section.route, icon: section.icon }] : navigationDestinations(section.id, access))
    return [...sectionEntries, { title: 'Settings', route: routes.settings, icon: Settings }].map(destination => ({
        id: `destination:${destination.route}`,
        label: destination.title,
        detail: '',
        icon: destination.icon,
        keywords: '',
        target: { href: `/${destination.route}` },
    }))
}

function createAction(id: string, label: string, href: string, icon: SearchResult['icon']): SearchResult {
    return { id: `create:${id}`, label, detail: '', icon, keywords: 'new create add', target: { href } }
}

/** Create actions the member may run. Each opens its page with the create dialog showing (`create` search parameter). */
export function createActionResults(permissions: SearchCreatePermissions): SearchResult[] {
    const { canCreate, canCreateStream, canCreateMeeting, canManageQuotes, canManageScheduledMessages } = permissions
    return [
        ...(canCreateStream ? [createAction('stream', 'New stream', `/${routes.streams}?create=stream`, AntennaSignal)] : []),
        ...(canCreateMeeting ? [createAction('meeting', 'New meeting', `/${routes.streams}?create=meeting`, VideoCamera)] : []),
        ...(canCreate ? [createAction('checklist', 'New checklist', `/${routes.checklists}?create=checklist`, TaskList)] : []),
        ...(canCreate ? [createAction('template', 'New checklist template', `/${routes.checklistTemplates}?create=template`, TaskList)] : []),
        ...(canCreate ? [createAction('broadcast', 'New broadcast', `/${routes.broadcasts}?create=broadcast`, Megaphone)] : []),
        ...(canCreate ? [createAction('venue', 'New venue', `/${routes.venueCatalog}?create=venue`, MapPin)] : []),
        ...(canManageScheduledMessages ? [createAction('message', 'New message', `/${routes.scheduledMessageNew}`, Message)] : []),
        ...(canManageQuotes ? [createAction('quote', 'Add quote', `/${routes.dailyQuotes}?create=quote`, Quote)] : []),
    ]
}
