import { Drawer as BaseDrawer } from '@base-ui/react/drawer'
import { cn } from '@moc/utils/cn'
import { useCallback, useMemo, useRef, useState, type HTMLAttributes, type ReactElement, type ReactNode } from 'react'
import { useIsLandscape } from '../../hooks/use-is-landscape'
import { MobileSheetHandle, mobileDrawerStackContentClassName, mobileDrawerStackPopupClassName } from './mobile-sheet'
import { useOverlayStack } from './overlay-provider'
import { ModalContext, type ModalCloseGuard, type ModalContextValue } from './modal-context'
import { ModalForm } from './modal-form'
import { ModalHeader } from './modal-header'
import { OverlayContent, OverlayFooter, type OverlayFooterProps } from './overlay-primitives'

// ─── Root ────────────────────────────────────────────────────────────
//
// Base UI's Dialog owns focus-trapping, scroll-lock and dismissal. We keep a
// thin context (controlling Base UI via `open`/`onOpenChange`) so the public
// `useModal()` contract — { state, actions, meta } — is preserved. Every close
// request funnels through `actions.close`, which defers to a registered close
// guard (see `useModalCloseGuard`) so Escape, backdrop press, swipe and the
// header close button all take the same path as the consumer's Cancel button.

type ModalRootProps = {
    children: ReactNode
    closeOnBackdropClick?: boolean
    closeOnEscape?: boolean
    defaultOpen?: boolean
    onOpenChange?: (nextOpen: boolean) => void
    open?: boolean
}

function ModalRoot({ children, closeOnBackdropClick = true, closeOnEscape = true, defaultOpen = false, onOpenChange, open }: ModalRootProps) {
    const isControlled = open !== undefined
    const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen)
    const closeGuardRef = useRef<ModalCloseGuard | null>(null)
    const isOpen = isControlled ? open : uncontrolledOpen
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

    const value = useMemo<ModalContextValue>(() => ({
        state: { isOpen, isTopmost: true, zIndex: 9000 },
        actions: {
            close,
            open: () => setOpen(true),
            setOpen,
        },
        meta: { closeOnBackdropClick, closeGuardRef },
    }), [close, closeOnBackdropClick, isOpen, setOpen])

    function handleOpenChange(nextOpen: boolean, eventDetails: BaseDrawer.Root.ChangeEventDetails) {
        if (nextOpen) {
            setOpen(true)
            return
        }
        if (!closeOnEscape && eventDetails.reason === 'escape-key') return
        if (!closeOnBackdropClick && eventDetails.reason === 'outside-press') return

        close()
    }

    return (
        <ModalContext.Provider value={value}>
            <BaseDrawer.Root
                open={isOpen}
                disablePointerDismissal={!closeOnBackdropClick}
                swipeDirection="down"
                onOpenChange={handleOpenChange}
            >
                {children}
            </BaseDrawer.Root>
        </ModalContext.Provider>
    )
}

// ─── Trigger ─────────────────────────────────────────────────────────

type ModalControlProps = Omit<HTMLAttributes<HTMLElement>, 'children'> & {
    children: ReactElement
}

function ModalTrigger({ children, className, ...props }: ModalControlProps) {
    const nativeButton = typeof children.type !== 'string' || children.type === 'button'

    return (
        <BaseDrawer.Trigger nativeButton={nativeButton} render={children} className={className} {...props} />
    )
}

// ─── Close ───────────────────────────────────────────────────────────

function ModalClose({ children, className, ...props }: ModalControlProps) {
    return (
        <BaseDrawer.Close render={children} className={className} {...props} />
    )
}

// ─── Portal ──────────────────────────────────────────────────────────

function ModalPortal({ children }: { children: ReactNode }) {
    const { state: overlayState } = useOverlayStack()
    return (
        <BaseDrawer.VirtualKeyboardProvider>
            <BaseDrawer.Portal container={overlayState.rootElement ?? undefined}>{children}</BaseDrawer.Portal>
        </BaseDrawer.VirtualKeyboardProvider>
    )
}

// ─── Backdrop ────────────────────────────────────────────────────────

function ModalBackdrop({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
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

// ─── Positioner ──────────────────────────────────────────────────────

function ModalPositioner({ children, className, ...props }: HTMLAttributes<HTMLDivElement>) {
    const isLandscape = useIsLandscape()

    return (
        <BaseDrawer.Viewport
            className={cn(
                'pointer-events-none fixed top-0 right-0 left-0 bottom-[var(--drawer-keyboard-inset,0px)] z-10 flex justify-center',
                isLandscape
                    ? 'items-end'
                    : 'items-center pt-[max(0.5rem,env(safe-area-inset-top))] pr-[max(0.5rem,env(safe-area-inset-right))] pb-[max(0.5rem,env(safe-area-inset-bottom))] pl-[max(0.5rem,env(safe-area-inset-left))]',
                className,
            )}
            {...props}
        >
            {children}
        </BaseDrawer.Viewport>
    )
}

// ─── Panel ───────────────────────────────────────────────────────────

type ModalPanelMode = 'compact' | 'full-screen' | 'edge-to-edge'
type ModalPanelProps = HTMLAttributes<HTMLDivElement> & Pick<BaseDrawer.Popup.Props, 'initialFocus' | 'finalFocus'>

function ModalPanelSurface({ children, className, mode, ...props }: ModalPanelProps & { mode: ModalPanelMode }) {
    const isLandscape = useIsLandscape()
    return (
        <BaseDrawer.Popup
            data-toast-safe-area={mode === 'edge-to-edge' ? undefined : ''}
            data-base-ui-swipe-ignore={isLandscape ? undefined : ''}
            className={cn(
                'pointer-events-auto flex w-full flex-col border border-secondary bg-primary shadow-xl outline-none',
                isLandscape
                    ? cn(
                        mobileDrawerStackPopupClassName,
                        '!max-w-none',
                        mode === 'edge-to-edge'
                            ? 'h-[calc(100dvh-var(--drawer-keyboard-inset,0px))] rounded-none border-0 shadow-none'
                            : cn(
                                'rounded-t-xl border-b-0',
                                mode === 'full-screen'
                                    ? 'h-[calc(100dvh-var(--drawer-keyboard-inset,0px)-max(0.5rem,env(safe-area-inset-top)))]'
                                    : 'min-h-[min(40dvh,calc(100dvh-var(--drawer-keyboard-inset,0px)-1rem))] max-h-[min(90dvh,calc(100dvh-var(--drawer-keyboard-inset,0px)-1rem))]',
                            ),
                    )
                    : 'max-h-[calc(100dvh-var(--drawer-keyboard-inset,0px)-1rem)] max-w-md origin-center rounded-xl transition-[opacity,transform] duration-200 motion-reduce:transition-none data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[ending-style]:scale-95 data-[ending-style]:opacity-0',
                className,
            )}
            {...props}
        >
            {isLandscape && mode !== 'edge-to-edge' ? <MobileSheetHandle /> : null}
            <div className={isLandscape ? mobileDrawerStackContentClassName : 'flex min-h-0 flex-1 flex-col'}>{children}</div>
        </BaseDrawer.Popup>
    )
}

function ModalPanel(props: ModalPanelProps) {
    return <ModalPanelSurface mode="compact" {...props} />
}

function ModalFullScreenPanelRoot(props: ModalPanelProps) {
    return <ModalPanelSurface mode="full-screen" {...props} />
}

function ModalFullScreenPanelEdgeToEdge(props: ModalPanelProps) {
    return <ModalPanelSurface mode="edge-to-edge" {...props} />
}

const ModalFullScreenPanel = Object.assign(ModalFullScreenPanelRoot, { EdgeToEdge: ModalFullScreenPanelEdgeToEdge })

// ─── Header / Content / Footer ───────────────────────────────────────

function ModalContent(props: HTMLAttributes<HTMLDivElement>) {
    return <OverlayContent {...props} />
}

function ModalFooter(props: OverlayFooterProps) {
    return <OverlayFooter {...props} />
}

// ─── Compound Export ─────────────────────────────────────────────────

export const Modal = Object.assign(ModalRoot, {
    Trigger: ModalTrigger,
    Portal: ModalPortal,
    Backdrop: ModalBackdrop,
    Positioner: ModalPositioner,
    Panel: ModalPanel,
    FullScreenPanel: ModalFullScreenPanel,
    Header: ModalHeader,
    Content: ModalContent,
    Footer: ModalFooter,
    Form: ModalForm,
    Close: ModalClose,
})
