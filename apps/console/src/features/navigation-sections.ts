import { routes } from '@/screens/console-routes'
import { scheduleItemIcons } from '@/features/schedule/schedule-item-icons'
import { Calendar, Package as Packages, Building, ListChecks as TaskList, SquaresFour as ViewGrid, Megaphone, Chat as Message, ChatText as ChatLines, Quotes as Quote, Broadcast as AntennaSignal, PaperPlaneRight as SendDiagonal, UsersThree as Group, Suitcase, FilmSlate as Movie } from '@moc/ui/icons'

export type NavigationSection = 'overview' | 'work' | 'production' | 'communications' | 'people'
export type NavigationDestination = { title: string; route: string; icon: typeof ViewGrid }
export type NavigationAccess = { canManageMembers: boolean; canManageScheduledMessages: boolean; canManageTelegram: boolean; canManageQuotes: boolean }
export type MobilePrimaryDestination = NavigationDestination & { section?: NavigationSection }
type PrimaryDestination = { id: NavigationSection; title: string; icon: typeof ViewGrid; route?: string }

const overview = { id: 'overview', title: 'Overview', icon: ViewGrid, route: routes.overview } as const
const checklists = { title: 'Checklists', icon: TaskList, route: routes.checklists }

/** The bottom bar highlights a destination's whole section when it names one. */
export const mobilePrimaryDestinations: MobilePrimaryDestination[] = [
    { ...overview, section: 'overview' },
    { title: 'Work', route: routes.work, icon: Suitcase, section: 'work' },
    checklists,
]

export const navigationSections: PrimaryDestination[] = [
    overview,
    { id: 'work', title: 'Work', icon: Suitcase },
    { id: 'production', title: 'Production', icon: Movie },
    { id: 'communications', title: 'Communications', icon: ChatLines },
    { id: 'people', title: 'People & resources', icon: Group },
]
const workDestinations: NavigationDestination[] = [
    { title: 'Calendar', route: routes.work, icon: Calendar },
    { title: 'Requests', route: routes.requests, icon: scheduleItemIcons.request },
    { title: 'Equipment bookings', route: routes.bookings, icon: scheduleItemIcons['equipment-checkout'] },
    { title: 'Venue bookings', route: routes.venues, icon: scheduleItemIcons.venue },
]
const productionDestinations: NavigationDestination[] = [
    { title: 'Streams', route: routes.streams, icon: AntennaSignal },
    { title: 'Broadcasts', route: routes.broadcasts, icon: Megaphone },
    checklists,
]
const communicationDestinations: NavigationDestination[] = [
    { title: 'Messages', route: routes.scheduledMessages, icon: Message },
    { title: 'Telegram', route: routes.telegram, icon: SendDiagonal },
]
const members: NavigationDestination = { title: 'Members', route: routes.members, icon: Group }
const resources: NavigationDestination[] = [
    { title: 'Equipment', route: routes.equipment, icon: Packages },
    { title: 'Venues', route: routes.venueCatalog, icon: Building },
]
const dailyQuotes: NavigationDestination = { title: 'Daily quotes', route: routes.dailyQuotes, icon: Quote }

export function navigationDestinations(section: NavigationSection, access: NavigationAccess): NavigationDestination[] {
    if (section === 'overview') return []
    if (section === 'work') return workDestinations
    if (section === 'production') return productionDestinations
    if (section === 'communications') return communicationDestinations.filter(destination => destination.route === routes.telegram ? access.canManageTelegram : access.canManageScheduledMessages)
    return [...(access.canManageMembers ? [members] : []), ...resources, ...(access.canManageQuotes ? [dailyQuotes] : [])]
}

export function navigationEntryRoute(section: NavigationSection, access: NavigationAccess): string | null {
    return navigationSections.find(destination => destination.id === section)?.route
        ?? navigationDestinations(section, access)[0]?.route
        ?? null
}

export function moreNavigationGroups(access: NavigationAccess): { title: string; destinations: NavigationDestination[] }[] {
    return navigationSections.map(section => ({
        title: section.title,
        destinations: navigationDestinations(section.id, access).filter(item => !mobilePrimaryDestinations.some(primary => primary.route === item.route)),
    })).filter(group => group.destinations.length > 0)
}

export function isNavigationSection(value: string | undefined): value is NavigationSection {
    return navigationSections.some(section => section.id === value)
}

export function navigationSectionForPath(pathname: string): NavigationSection | null {
    const route = pathname.split('/')[1]
    if (route === routes.overview) return 'overview'
    if (route === routes.schedule || workDestinations.some(destination => destination.route === route)) return 'work'
    if (productionDestinations.some(destination => destination.route === route)) return 'production'
    if (communicationDestinations.some(destination => destination.route === route)) return 'communications'
    if ([members, ...resources, dailyQuotes].some(destination => destination.route === route)) return 'people'
    return null
}
