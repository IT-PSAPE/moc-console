import { useIsLandscape } from '@moc/ui/hooks/use-is-landscape'
import { WorkspaceSwitcherDesktop } from './workspace-switcher-desktop'
import { WorkspaceSwitcherMobile } from './workspace-switcher-mobile'

export function WorkspaceSwitcher() {
    const isPhone = useIsLandscape()

    if (isPhone) return <WorkspaceSwitcherMobile />
    return <WorkspaceSwitcherDesktop />
}
