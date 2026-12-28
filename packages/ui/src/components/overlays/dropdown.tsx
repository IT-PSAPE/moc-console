import { Menu } from '@base-ui/react/menu'
import { cn } from '@moc/utils/cn'
import { createContext, useContext, useRef, useState, type ComponentProps, type HTMLAttributes, type ReactElement, type ReactNode } from 'react'
import { useIsLandscape } from '../../hooks/use-is-landscape'
import { useSheetListActions } from '../../hooks/use-sheet-list-actions'
import { Drawer } from './drawer'
import { mobileSheetListClassName, mobileSheetListContentClassName, mobileSheetPositionerClassName } from './mobile-sheet'
import { popupMotionClassName } from './overlay-motion'
import { useOverlayStack } from './overlay-provider'

// ─── Placement ───────────────────────────────────────────────────────
//
// Preserves the historical `placement` prop shape and maps it onto Base UI's
// Floating-UI-based `side` + `align` props on the Positioner.

type Placement =
    | 'top' | 'top-start' | 'top-end'
    | 'bottom' | 'bottom-start' | 'bottom-end'
    | 'left' | 'left-start' | 'left-end'
    | 'right' | 'right-start' | 'right-end'

function toSideAlign(placement: Placement): { side: 'top' | 'bottom' | 'left' | 'right'; align: 'start' | 'center' | 'end' } {
    const dash = placement.indexOf('-')
    const side = (dash === -1 ? placement : placement.slice(0, dash)) as 'top' | 'bottom' | 'left' | 'right'
    const alignPart = dash === -1 ? '' : placement.slice(dash + 1)
    const align = alignPart === 'start' ? 'start' : alignPart === 'end' ? 'end' : 'center'
    return { side, align }
}

type DropdownContextValue = {
    isLandscape: boolean
    placement: Placement
}

const DropdownContext = createContext<DropdownContextValue>({ isLandscape: false, placement: 'bottom' })

const dropdownItemClassName = [
    'flex h-control cursor-pointer items-center gap-2 rounded-md px-2.5 label-sm font-medium text-secondary outline-none landscape:h-control-lg',
    'data-[highlighted]:bg-secondary data-[highlighted]:text-primary',
    'data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50',
].join(' ')

// ─── Root ────────────────────────────────────────────────────────────

type DropdownRootProps = {
    children: ReactNode
    closeOnEscape?: boolean
    defaultOpen?: boolean
    onOpenChange?: (nextOpen: boolean) => void
    open?: boolean
    placement?: Placement
}

function DropdownRoot({ children, closeOnEscape = true, defaultOpen, onOpenChange, open, placement = 'bottom' }: DropdownRootProps) {
    const isLandscape = useIsLandscape()
    const { actionsRef, handleSheetOpenChangeComplete } = useSheetListActions<Menu.Root.Actions>()
    const isControlled = open !== undefined
    const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen ?? false)
    const triggerRef = useRef<HTMLElement | null>(null)
    const isOpen = isControlled ? open : uncontrolledOpen
    function handleOpenChange(nextOpen: boolean, eventDetails: Menu.Root.ChangeEventDetails) {
        if (!closeOnEscape && eventDetails.reason === 'escape-key') return
        // A menu, unlike a select, removes itself on closing even when it has an actionsRef.
        if (!nextOpen && isLandscape) eventDetails.preventUnmountOnClose()
        if (nextOpen) triggerRef.current = eventDetails.trigger instanceof HTMLElement ? eventDetails.trigger : null

        if (!isControlled) {
            setUncontrolledOpen(nextOpen)
        }
        onOpenChange?.(nextOpen)
    }

    function handleDrawerOpenChange(nextOpen: boolean) {
        // Closed through the menu, so it knows to stay until the sheet has slid away.
        if (!nextOpen && isOpen) actionsRef.current?.close()
    }

    const dropdown = (
        <DropdownContext.Provider value={{ isLandscape, placement }}>
            <Menu.Root actionsRef={isLandscape ? actionsRef : undefined} modal={!isLandscape} open={isOpen} onOpenChange={handleOpenChange}>
                {children}
            </Menu.Root>
        </DropdownContext.Provider>
    )

    if (!isLandscape) return dropdown

    return <Drawer mobileSide="bottom" open={isOpen} onOpenChange={handleDrawerOpenChange} onOpenChangeComplete={handleSheetOpenChangeComplete} triggerRef={triggerRef}>{dropdown}</Drawer>
}

// ─── Trigger ─────────────────────────────────────────────────────────
//
// Reuses the supplied interactive element as Base UI's trigger, avoiding
// wrapper elements and nested buttons.

type DropdownTriggerProps = Omit<HTMLAttributes<HTMLElement>, 'children'> & {
    children: ReactElement
}

function DropdownTrigger({ children, className, ...props }: DropdownTriggerProps) {
    const nativeButton = typeof children.type !== 'string' || children.type === 'button'

    return (
        <Menu.Trigger nativeButton={nativeButton} render={children} className={className} {...props} />
    )
}

// ─── Panel ───────────────────────────────────────────────────────────

function DropdownPanel({ children, className, ...props }: HTMLAttributes<HTMLDivElement>) {
    const { isLandscape, placement } = useContext(DropdownContext)
    const { side, align } = toSideAlign(placement)
    const { state: overlayState } = useOverlayStack()

    if (isLandscape) {
        return (
            <Drawer.Portal>
                <Drawer.Backdrop />
                <Menu.Portal container={overlayState.rootElement ?? undefined}>
                    <Menu.Positioner className={mobileSheetPositionerClassName}>
                        <Drawer.Panel aria-label={props['aria-label'] ?? (props['aria-labelledby'] ? undefined : 'Actions')} aria-labelledby={props['aria-labelledby']}>
                            <Drawer.Content className={mobileSheetListContentClassName}>
                                <Menu.Popup className={cn(mobileSheetListClassName, 'outline-none', className)} {...props}>
                                    {children}
                                </Menu.Popup>
                            </Drawer.Content>
                        </Drawer.Panel>
                    </Menu.Positioner>
                </Menu.Portal>
            </Drawer.Portal>
        )
    }

    return (
        <Menu.Portal container={overlayState.rootElement ?? undefined}>
            <Menu.Positioner side={side} align={align} sideOffset={6} className="z-popup outline-none">
                <Menu.Popup
                    className={cn(
                        'pointer-events-auto flex min-w-48 max-w-[calc(100vw-1rem)] flex-col overflow-x-hidden overflow-y-auto rounded-lg border border-secondary bg-primary p-1 shadow-lg outline-none',
                        popupMotionClassName,
                        className,
                    )}
                    {...props}
                >
                    {children}
                </Menu.Popup>
            </Menu.Positioner>
        </Menu.Portal>
    )
}

// ─── Item ────────────────────────────────────────────────────────────

type DropdownItemProps = Omit<ComponentProps<typeof Menu.Item>, 'children' | 'className' | 'onClick'> & {
    children: ReactNode
    className?: string
    onClick?: ComponentProps<typeof Menu.Item>['onClick']
    onSelect?: () => void
    /** `danger` marks an action that deletes, rejects or ends something. */
    tone?: 'default' | 'danger'
}

function DropdownItem({ children, className, onClick, onSelect, tone = 'default', ...props }: DropdownItemProps) {
    function handleClick(event: Parameters<NonNullable<ComponentProps<typeof Menu.Item>['onClick']>>[0]) {
        onClick?.(event)
        onSelect?.()
    }

    return (
        <Menu.Item
            className={cn(dropdownItemClassName, tone === 'danger' && 'text-error data-[highlighted]:text-error', className)}
            onClick={handleClick}
            {...props}
        >
            {children}
        </Menu.Item>
    )
}

type DropdownLinkProps = {
    children: ReactNode
    className?: string
    render: ReactElement
}

function DropdownLink({ children, className, render }: DropdownLinkProps) {
    return (
        <Menu.Item nativeButton={false} render={render} className={cn(dropdownItemClassName, className)}>
            {children}
        </Menu.Item>
    )
}

// ─── Separator ───────────────────────────────────────────────────────

function DropdownSeparator({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
    return <Menu.Separator className={cn('my-1 -mx-1 h-px shrink-0 bg-border-secondary', className)} {...props} />
}

// ─── Compound Export ─────────────────────────────────────────────────

export const Dropdown = Object.assign(DropdownRoot, {
    Trigger: DropdownTrigger,
    Panel: DropdownPanel,
    Item: DropdownItem,
    Link: DropdownLink,
    Separator: DropdownSeparator,
})
