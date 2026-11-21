import { routes } from '@/screens/console-routes'
import { Package as Packages, Building, ListChecks as TaskList, SquaresFour as ViewGrid, Megaphone, Chat as Message, ChatText as ChatLines, Quotes as Quote, Broadcast as AntennaSignal, PaperPlaneRight as SendDiagonal, UsersThree as Group, Suitcase, FilmSlate as Movie } from '@phosphor-icons/react'

export type NavigationSection = 'overview' | 'work' | 'production' | 'communications' | 'people'
export type NavigationDestination = { title: string; route: string; icon: typeof ViewGrid }
export type NavigationAccess = { canManageMembers: boolean; canManageScheduledMessages: boolean; canManageTelegram: boolean; canManageQuotes: boolean }
type PrimaryDestination = { id: NavigationSection; title: string; icon: typeof ViewGrid; route?: string }

const overview = { id: 'overview', title: 'Overview', icon: ViewGrid, route: routes.overview } as const
const work = { id: 'work', title: 'Work', icon: Suitcase, route: routes.work } as const
const checklists = { title: 'Checklists', icon: TaskList, route: routes.checklists }

export const mobilePrimaryDestinations: NavigationDestination[] = [overview, work, checklists]

export const navigationSections: PrimaryDestination[] = [
    overview,
    work,
    { id: 'production', title: 'Production', icon: Movie },
    { id: 'communications', title: 'Communications', icon: ChatLines },
    { id: 'people', title: 'People & resources', icon: Group },
]
const productionDestinations: NavigationDestination[] = [
    { title: 'Streams', route: routes.streams, icon: AntennaSignal },
    { title: 'Broadcast', route: routes.broadcasts, icon: Megaphone },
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
    if (section === 'overview' || section === 'work') return []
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
    if ([routes.work, routes.schedule, routes.requests, routes.bookings, routes.venues].some(destination => destination === route)) return 'work'
    if (productionDestinations.some(destination => destination.route === route)) return 'production'
    if (communicationDestinations.some(destination => destination.route === route)) return 'communications'
    if ([members, ...resources, dailyQuotes].some(destination => destination.route === route)) return 'people'
    return null
}
