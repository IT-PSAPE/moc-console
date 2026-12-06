import { Drawer as BaseDrawer } from '@base-ui/react/drawer'
import { cn } from '@moc/utils/cn'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type HTMLAttributes, type ReactElement, type ReactNode, type RefObject } from 'react'
import { useIsLandscape } from '../../hooks/use-is-landscape'
import { MobileSheetHandle, mobileDrawerStackContentClassName, mobileDrawerStackPopupClassName } from './mobile-sheet'
import { useOverlayStack } from './overlay-provider'
import { overlayHeaderClassName, OverlayFooter, type OverlayFooterProps } from './overlay-primitives'
import { isOpeningTriggerPress } from './external-trigger-press'

// ─── Context ─────────────────────────────────────────────────────────
//
// Backed by Base UI's Drawer (focus-trap, scroll-lock, dismissal and swipe
// gestures), controlled
// via `open`/`onOpenChange`. The context preserves the public `useDrawer()`
// contract { state, actions, meta } that drawer content relies on to close
// itself.

type Side = 'left' | 'right' | 'top' | 'bottom'

const swipeDirectionBySide = {
    bottom: 'down',
    left: 'left',
    right: 'right',
    top: 'up',
} as const

type DrawerContextValue = {
    state: {
        isOpen: boolean
        isSheet: boolean
        isTopmost: boolean
        zIndex: number
        side: Side
    }
    actions: {
        close: () => void
        open: () => void
        setOpen: (nextOpen: boolean) => void
    }
    meta: {
        closeOnBackdropClick: boolean
        closeGuardRef: RefObject<DrawerCloseGuard | null>
    }
}

export type DrawerCloseGuard = () => void

const DrawerContext = createContext<DrawerContextValue | null>(null)
const MOBILE_SNAP_POINTS = [0.55, 1]
type DrawerSnapPoint = NonNullable<BaseDrawer.Root.Props['snapPoints']>[number]

export function useDrawer() {
    const context = useContext(DrawerContext)

    if (!context) {
        throw new Error('useDrawer must be used within a Drawer')
    }

    return context
}

// ─── Root ────────────────────────────────────────────────────────────

type DrawerRootProps = {
    children: ReactNode
    closeOnBackdropClick?: boolean
    closeOnEscape?: boolean
    defaultOpen?: boolean
    onOpenChange?: (nextOpen: boolean) => void
    open?: boolean
    side?: Side
    mobileSide?: Side
    triggerRef?: RefObject<HTMLElement | null>
    /** Snap point a phone bottom sheet opens at: `0.55` (peek, default) or `1` (full height). */
    defaultSnapPoint?: number
}

function DrawerRoot({ children, closeOnBackdropClick = true, closeOnEscape = true, defaultOpen = false, defaultSnapPoint = MOBILE_SNAP_POINTS[0], mobileSide, onOpenChange, open, side = 'right', triggerRef }: DrawerRootProps) {
    const isLandscape = useIsLandscape()
    const isControlled = open !== undefined
    const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen)
    const [snapPoint, setSnapPoint] = useState<DrawerSnapPoint | null>(defaultSnapPoint)
    const closeGuardRef = useRef<DrawerCloseGuard | null>(null)
    const isOpen = isControlled ? open : uncontrolledOpen
    const hasNewPointerPress = useRef(false)
    useEffect(() => {
        hasNewPointerPress.current = false
        if (!isOpen || !triggerRef) return
        const ownerDocument = triggerRef.current?.ownerDocument
        function handlePointerDown() { hasNewPointerPress.current = true }
        ownerDocument?.addEventListener('pointerdown', handlePointerDown, true)
        return () => ownerDocument?.removeEventListener('pointerdown', handlePointerDown, true)
    }, [isOpen, triggerRef])
    const isLandscapeSheet = isLandscape && mobileSide !== undefined
    const effectiveSide = isLandscapeSheet ? mobileSide : side
    const setOpen = useCallback((nextOpen: boolean) => {
        if (!isControlled) {
            setUncontrolledOpen(nextOpen)
        }
        onOpenChange?.(nextOpen)
    }, [isControlled, onOpenChange])

    const close = useCallback(() => {
        const guard = closeGuardRef.current
        if (guard) guard()
        else setOpen(false)
    }, [setOpen])

    const value = useMemo<DrawerContextValue>(() => ({
        state: { isOpen, isSheet: isLandscapeSheet, isTopmost: true, zIndex: 9000, side: effectiveSide },
        actions: {
            close,
            open: () => setOpen(true),
            setOpen,
        },
        meta: { closeOnBackdropClick, closeGuardRef },
    }), [close, closeOnBackdropClick, effectiveSide, isLandscapeSheet, isOpen, setOpen])

    function handleOpenChange(nextOpen: boolean, eventDetails: BaseDrawer.Root.ChangeEventDetails) {
        if (!nextOpen && eventDetails.reason === 'outside-press' && isOpeningTriggerPress(eventDetails.event, triggerRef?.current ?? null, hasNewPointerPress.current)) {
            eventDetails.cancel()
            return
        }
        if (!nextOpen && !closeOnBackdropClick && eventDetails.reason === 'outside-press') return
        if (!nextOpen && !closeOnEscape && eventDetails.reason === 'escape-key') {
            return
        }

        if (nextOpen && isLandscapeSheet && snapPoint === null) {
            setSnapPoint(defaultSnapPoint)
        }
        if (nextOpen) setOpen(true)
        else close()
    }

    return (
        <DrawerContext.Provider value={value}>
            <BaseDrawer.Root
                open={isOpen}
                disablePointerDismissal={!closeOnBackdropClick}
                swipeDirection={swipeDirectionBySide[effectiveSide]}
                snapPoints={isLandscapeSheet ? MOBILE_SNAP_POINTS : undefined}
                snapPoint={isLandscapeSheet ? snapPoint : null}
                defaultSnapPoint={defaultSnapPoint}
                snapToSequentialPoints={isLandscapeSheet}
                onOpenChange={handleOpenChange}
                onSnapPointChange={setSnapPoint}
            >
                {children}
            </BaseDrawer.Root>
        </DrawerContext.Provider>
    )
}

// ─── Trigger ─────────────────────────────────────────────────────────

type DrawerControlProps = Omit<HTMLAttributes<HTMLElement>, 'children'> & {
    children: ReactElement
}

function DrawerTrigger({ children, className, ...props }: DrawerControlProps) {
    const nativeButton = typeof children.type !== 'string' || children.type === 'button'

    return (
        <BaseDrawer.Trigger nativeButton={nativeButton} render={children} className={className} {...props} />
    )
}

// ─── Close ───────────────────────────────────────────────────────────

function DrawerClose({ children, className, ...props }: DrawerControlProps) {
    return (
        <BaseDrawer.Close render={children} className={className} {...props} />
    )
}

// ─── Portal ──────────────────────────────────────────────────────────

function DrawerPortal({ children }: { children: ReactNode }) {
    const { state: overlayState } = useOverlayStack()
    return (
        <BaseDrawer.VirtualKeyboardProvider>
            <BaseDrawer.Portal container={overlayState.rootElement ?? undefined}>{children}</BaseDrawer.Portal>
        </BaseDrawer.VirtualKeyboardProvider>
    )
}

// ─── Backdrop ────────────────────────────────────────────────────────

function DrawerBackdrop({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
    return (
        <BaseDrawer.Backdrop
            className={cn(
                'pointer-events-auto fixed inset-0 z-0 bg-overlay/50 backdrop-blur-[2px]',
                'transition-opacity duration-200 motion-reduce:transition-none data-[starting-style]:opacity-0 data-[ending-style]:opacity-0',
                className,
            )}
            {...props}
        />
    )
}

// ─── Panel ───────────────────────────────────────────────────────────

const panelClassesBySide: Record<Side, string> = {
    left: 'top-0 bottom-[var(--drawer-keyboard-inset,0px)] left-0 w-full max-w-md max-h-[calc(100dvh-var(--drawer-keyboard-inset,0px))]',
    right: 'top-0 bottom-[var(--drawer-keyboard-inset,0px)] right-0 w-full max-w-md max-h-[calc(100dvh-var(--drawer-keyboard-inset,0px))]',
    top: 'inset-x-0 top-0 h-auto max-h-[min(80dvh,calc(100dvh-var(--drawer-keyboard-inset,0px)-1rem))]',
    bottom: 'inset-x-0 bottom-[var(--drawer-keyboard-inset,0px)] h-auto max-h-[min(80dvh,calc(100dvh-var(--drawer-keyboard-inset,0px)-1rem))] landscape:h-[calc(100dvh-var(--drawer-keyboard-inset,0px)-max(0.5rem,env(safe-area-inset-top)))] landscape:max-h-[min(94dvh,calc(100dvh-var(--drawer-keyboard-inset,0px)-1rem))]',
}

const slideBySide: Record<Side, string> = {
    left: '[transform:translateX(var(--drawer-swipe-movement-x))] data-[starting-style]:[transform:translateX(-100%)] data-[ending-style]:[transform:translateX(-100%)]',
    right: '[transform:translateX(var(--drawer-swipe-movement-x))] data-[starting-style]:[transform:translateX(100%)] data-[ending-style]:[transform:translateX(100%)]',
    top: '[transform:translateY(var(--drawer-swipe-movement-y))] data-[starting-style]:[transform:translateY(-100%)] data-[ending-style]:[transform:translateY(-100%)]',
    bottom: '[transform:translateY(var(--drawer-swipe-movement-y))] data-[starting-style]:[transform:translateY(100%)] data-[ending-style]:[transform:translateY(100%)]',
}

function DrawerPanel({ children, className, ...props }: HTMLAttributes<HTMLDivElement> & { initialFocus?: BaseDrawer.Popup.Props['initialFocus'] }) {
    const { state } = useDrawer()

    return (
        <BaseDrawer.Viewport className="pointer-events-none fixed top-0 right-0 left-0 bottom-[var(--drawer-keyboard-inset,0px)] z-10">
            <BaseDrawer.Popup
                data-toast-safe-area=""
                className={cn(
                    'pointer-events-auto fixed w-full outline-none',
                    state.isSheet && '!max-w-none',
                    !state.isSheet && 'pt-[max(0.5rem,env(safe-area-inset-top))] pr-[max(0.5rem,env(safe-area-inset-right))] pb-[max(0.5rem,env(safe-area-inset-bottom))] pl-[max(0.5rem,env(safe-area-inset-left))]',
                    panelClassesBySide[state.side],
                    state.isSheet ? mobileDrawerStackPopupClassName : slideBySide[state.side],
                    className,
                )}
                {...props}
            >
                <div className={cn('flex h-full flex-col border border-secondary bg-primary shadow-xl', state.isSheet ? 'rounded-t-xl border-b-0' : 'rounded-xl')}>
                    {state.isSheet ? <MobileSheetHandle /> : null}
                    <div className={state.isSheet ? mobileDrawerStackContentClassName : 'flex min-h-0 flex-1 flex-col'}>{children}</div>
                </div>
            </BaseDrawer.Popup>
        </BaseDrawer.Viewport>
    )
}

// ─── Header / Content / Footer ───────────────────────────────────────

function DrawerHeader({ children, className, ...props }: HTMLAttributes<HTMLDivElement>) {
    return <div className={cn(overlayHeaderClassName, className)} {...props}>{children}</div>
}

// The drawer's heading: a real <h2> that names the dialog. Kept apart from
// `Drawer.Header` so the close button beside it is not part of the name.
function DrawerTitle({ children, className, ...props }: HTMLAttributes<HTMLHeadingElement>) {
    return <BaseDrawer.Title render={<h2 />} className={cn('min-w-0 flex-1 label-md', className)} {...props}>{children}</BaseDrawer.Title>
}

function DrawerContent({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
    return <BaseDrawer.Content className={cn('min-h-0 flex flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-5 py-4 landscape:pb-[max(1rem,env(safe-area-inset-bottom))]', className)} {...props} />
}

function DrawerFooter(props: OverlayFooterProps) {
    return <OverlayFooter {...props} />
}

// ─── Compound Export ─────────────────────────────────────────────────

export const Drawer = Object.assign(DrawerRoot, {
    Trigger: DrawerTrigger,
    Portal: DrawerPortal,
    Backdrop: DrawerBackdrop,
    Panel: DrawerPanel,
    Header: DrawerHeader,
    Title: DrawerTitle,
    Content: DrawerContent,
    Footer: DrawerFooter,
    Close: DrawerClose,
})
