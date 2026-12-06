import { useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useSidebar } from '@moc/ui/components/navigation/sidebar'
import type { PopoverChangeEventDetails } from '@moc/ui/components/overlays/popover'
import { useNavigationAccess } from './use-navigation-access'
import { getNavigationAttention, getNavigationAttentionBadge, type NavigationAttentionBadge } from './navigation-attention'
import { useWorkAttentionCounts } from './schedule/use-work-attention-counts'
import { isNavigationSection, mobilePrimaryDestinations, moreNavigationGroups, navigationDestinations, navigationEntryRoute, navigationSectionForPath, navigationSections, type MobilePrimaryDestination, type NavigationSection } from './navigation-sections'

export function useAppNavigation(canManageScheduledMessages: boolean) {
    const { pathname, key: locationKey } = useLocation()
    const navigate = useNavigate()
    const sidebar = useSidebar()
    const railRef = useRef<HTMLElement | null>(null)
    const activeSection = navigationSectionForPath(pathname)
    const access = useNavigationAccess(canManageScheduledMessages)
    const [preview, setPreview] = useState<{ section: NavigationSection; locationKey: string; isOpen: boolean } | null>(null)
    const moreGroups = moreNavigationGroups(access)
    const attention = getNavigationAttention(useWorkAttentionCounts())

    if (preview && preview.locationKey !== locationKey) setPreview(null)

    function changePreview(open: boolean, eventDetails: PopoverChangeEventDetails): void {
        if (!open) {
            closePreview()
            return
        }
        const section = eventDetails.trigger?.getAttribute('data-section')
        if (section && isNavigationSection(section)) setPreview({ section, locationKey, isOpen: true })
    }

    function closePreview(): void {
        setPreview(current => current ? { ...current, isOpen: false } : null)
    }

    function openPreviewWithKeyboard(event: KeyboardEvent<HTMLElement>): void {
        const section = event.currentTarget.dataset.section
        if (event.key !== 'ArrowRight' || !isNavigationSection(section)) return
        event.preventDefault()
        setPreview({ section, locationKey, isOpen: true })
    }

    function pinPreview(): void {
        if (preview) pinSection(preview.section)
    }

    function pinSection(section: NavigationSection): void {
        const entryRoute = navigationEntryRoute(section, access)
        if (!entryRoute) return
        if (activeSection !== section) navigate(`/${entryRoute}`)
        closePreview()
        sidebar.actions.expand()
    }

    function selectDesktopSection(event: MouseEvent<HTMLElement>): void {
        const section = event.currentTarget.dataset.section
        if (!isNavigationSection(section)) return
        closePreview()
        const entryRoute = navigationEntryRoute(section, access)
        if (entryRoute) navigate(`/${entryRoute}`)
    }

    function isRouteActive(route: string): boolean {
        return pathname === `/${route}` || pathname.startsWith(`/${route}/`)
    }

    function isMobilePrimaryActive({ route, section }: MobilePrimaryDestination): boolean {
        return section ? activeSection === section : isRouteActive(route)
    }

    function sectionAttention(section: NavigationSection): NavigationAttentionBadge {
        return getNavigationAttentionBadge(attention.sections[section])
    }

    function routeAttention(route: string): NavigationAttentionBadge {
        return getNavigationAttentionBadge(attention.routes[route])
    }

    const isMoreActive = !mobilePrimaryDestinations.some(isMobilePrimaryActive) && moreGroups.some(group => group.destinations.some(item => isRouteActive(item.route)))

    return {
        state: { activeSection, isMoreActive, isCollapsed: sidebar.state.isCollapsed, isPreviewOpen: sidebar.state.isCollapsed && preview?.isOpen === true },
        actions: { selectDesktopSection, pinPreview, changePreview, closePreview, openPreviewWithKeyboard, toggleCollapsed: sidebar.actions.toggleCollapsed, isRouteActive, isMobilePrimaryActive, sectionAttention, routeAttention },
        meta: {
            railRef,
            previewTriggerId: preview ? `navigation-preview-${preview.section}` : null,
            previewTitle: navigationSections.find(section => section.id === preview?.section)?.title ?? 'Navigation',
            previewDestinations: preview ? navigationDestinations(preview.section, access) : [],
            sections: navigationSections.filter(section => section.id !== 'communications' || access.canManageScheduledMessages || access.canManageTelegram),
            moreGroups,
            title: navigationSections.find(section => section.id === activeSection)?.title ?? 'Navigation',
            destinations: activeSection ? navigationDestinations(activeSection, access) : [],
        },
    }
}
