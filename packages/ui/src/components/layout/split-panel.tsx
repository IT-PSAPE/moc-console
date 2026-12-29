import { createPortal } from 'react-dom'
import { cn } from '@moc/utils/cn'
import { X as Xmark } from '../../icons'
import { createContext, memo, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState, type ComponentProps, type HTMLAttributes, type ReactNode, type RefObject } from 'react'
import { Button } from '../controls/button'
import { ResizeHandle } from '../controls/resize-handle'
import { OverlayContent, OverlayFooter, OverlayHeader, type OverlayFooterProps } from '../overlays/overlay-primitives'
import { mobileSheetRecordPanelClassName } from '../overlays/mobile-sheet'
import { LANDSCAPE_BREAKPOINT, useIsLandscape } from '../../hooks/use-is-landscape'
import { useSplitPanelSize } from '../../hooks/use-split-panel-size'
import { Drawer } from '../overlays/drawer'
import { OverlayProvider, useOverlayStack } from '../overlays/overlay-provider'
import { DelayedVisibility } from '../feedback/delayed-visibility'
import { LoadingSpinner } from '../feedback/spinner'

type SplitPanelContextValue = {
    state: {
        isDesktopOpen: boolean
        isLandscape: boolean
        isOpen: boolean
        isResizing: boolean
        isSplit: boolean
        maximumRatio: number
        minimumRatio: number
        primaryRatio: number
    }
    actions: {
        close: () => void
        open: () => void
        resetRatio: () => void
        resizeAt: (clientX: number) => void
        resizeBy: (amount: number) => void
        resizeToBoundary: (boundary: 'minimum' | 'maximum') => void
        setResizing: (resizing: boolean) => void
        setOpen: (open: boolean) => void
    }
    meta: {
        detailLabel: string
        detailRef: RefObject<HTMLDivElement | null>
        primaryRef: RefObject<HTMLDivElement | null>
        rootRef: RefObject<HTMLDivElement | null>
    }
}

const SplitPanelContext = createContext<SplitPanelContextValue | null>(null)

export function useSplitPanel() {
    const context = useContext(SplitPanelContext)

    if (!context) {
        throw new Error('useSplitPanel must be used within a SplitPanel')
    }

    return context
}

type SplitPanelRootProps = HTMLAttributes<HTMLDivElement> & {
    defaultRatio?: number
    detailLabel: string
    onRatioChange?: (ratio: number) => void
    onOpenChange: (open: boolean) => void
    open: boolean
    ratio?: number
    /**
     * localStorage key under which the user's chosen split is remembered.
     * Defaults to one derived from `detailLabel`; pass `null` to disable.
     */
    storageKey?: string | null
}

const DEFAULT_RATIO = 0.38

function storageKeyFor(detailLabel: string): string {
    return `moc.split-panel.${detailLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
}

function readStoredRatio(key: string | null, fallback: number): number {
    if (!key) return fallback
    try {
        const parsed = Number.parseFloat(window.localStorage.getItem(key) ?? '')
        return Number.isFinite(parsed) && parsed > 0 && parsed < 1 ? parsed : fallback
    } catch {
        return fallback
    }
}

function writeStoredRatio(key: string | null, ratio: number): void {
    if (!key) return
    try { window.localStorage.setItem(key, String(ratio)) } catch { /* storage unavailable */ }
}

function SplitPanelRoot({ children, className, defaultRatio = DEFAULT_RATIO, detailLabel, onRatioChange, onOpenChange, open, ratio, storageKey, ...props }: SplitPanelRootProps) {
    const resolvedStorageKey = storageKey === undefined ? storageKeyFor(detailLabel) : storageKey
    const isLandscape = useIsLandscape()
    const isOpen = open
    const isDesktopOpen = open && !isLandscape
    const rootRef = useRef<HTMLDivElement | null>(null)
    const primaryRef = useRef<HTMLDivElement | null>(null)
    const detailRef = useRef<HTMLDivElement | null>(null)
    const [uncontrolledRatio, setUncontrolledRatio] = useState(() => readStoredRatio(resolvedStorageKey, defaultRatio))
    const [isResizing, setResizing] = useState(false)
    const { canSplit, clampRatio, maximumRatio, minimumRatio, paneWidth, primaryRatio } = useSplitPanelSize({ rootRef, isLandscape, preferredRatio: ratio ?? uncontrolledRatio })
    const isSplit = isDesktopOpen && canSplit

    const updateRatio = useCallback((nextRatio: number) => {
        const clampedRatio = clampRatio(nextRatio)
        if (ratio === undefined) setUncontrolledRatio(clampedRatio)
        writeStoredRatio(resolvedStorageKey, clampedRatio)
        onRatioChange?.(clampedRatio)
    }, [clampRatio, onRatioChange, ratio, resolvedStorageKey])

    const resizeAt = useCallback((clientX: number) => {
        const rootBounds = rootRef.current?.getBoundingClientRect()
        if (!rootBounds || !paneWidth) return
        updateRatio((clientX - rootBounds.left) / paneWidth)
    }, [paneWidth, updateRatio])

    const resizeBy = useCallback((amount: number) => updateRatio(primaryRatio + amount), [primaryRatio, updateRatio])
    const resizeToBoundary = useCallback((boundary: 'minimum' | 'maximum') => updateRatio(boundary === 'minimum' ? minimumRatio : maximumRatio), [maximumRatio, minimumRatio, updateRatio])
    const resetRatio = useCallback(() => updateRatio(defaultRatio), [defaultRatio, updateRatio])
    const close = useCallback(() => onOpenChange(false), [onOpenChange])
    const openPanel = useCallback(() => onOpenChange(true), [onOpenChange])

    const value = useMemo<SplitPanelContextValue>(() => ({
        state: { isDesktopOpen, isLandscape, isOpen, isResizing, isSplit, maximumRatio, minimumRatio, primaryRatio },
        actions: {
            close,
            open: openPanel,
            resetRatio,
            resizeAt,
            resizeBy,
            resizeToBoundary,
            setResizing,
            setOpen: onOpenChange,
        },
        meta: { detailLabel, detailRef, primaryRef, rootRef },
    }), [close, detailLabel, isDesktopOpen, isLandscape, isOpen, isResizing, isSplit, maximumRatio, minimumRatio, onOpenChange, openPanel, primaryRatio, resetRatio, resizeAt, resizeBy, resizeToBoundary])

    return (
        <SplitPanelContext.Provider value={value}>
            <div ref={rootRef} className={cn('flex h-full min-h-0 min-w-0 overflow-hidden', isSplit && isResizing && 'cursor-col-resize select-none', className)} {...props}>
                {children}
            </div>
        </SplitPanelContext.Provider>
    )
}

function SplitPanelPrimary({ children, className, style, ...props }: HTMLAttributes<HTMLDivElement>) {
    const { state, meta: { primaryRef } } = useSplitPanel()
    const paneStyle = state.isSplit ? { flex: `${state.primaryRatio} 1 0px`, ...style } : style

    return (
        <div ref={primaryRef} data-page-scroller="" className={cn('min-h-0 min-w-0 flex-1 overflow-y-auto', state.isDesktopOpen && !state.isSplit && 'hidden', className)} style={paneStyle} {...props}>
            {children}
        </div>
    )
}

// Keeps showing the last record while the phone sheet slides away: the consumer
// has already cleared its selection by then and would render an empty panel.
const RetainedContent = memo(
    function RetainedContent({ children }: { children: ReactNode; isActive: boolean }) { return children },
    (_previous, next) => !next.isActive,
)

function SplitPanelDetail({ children, className, style, ...props }: HTMLAttributes<HTMLDivElement>) {
    const { state, actions, meta: { detailLabel, detailRef, primaryRef } } = useSplitPanel()
    const paneStyle = state.isSplit ? { flex: `${1 - state.primaryRatio} 1 0px`, ...style } : style
    const [contentHost] = useState(() => {
        if (typeof document === 'undefined') return null
        const host = document.createElement('div')
        host.className = 'flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden'
        return host
    })
    // Dialogs opened from the detail move with it. Left in the page's own root, one that is
    // open while a phone is turned upright would end up behind the sheet, out of reach.
    const [overlayHost] = useState(() => {
        if (typeof document === 'undefined') return undefined
        const host = document.createElement('div')
        // An opening sheet hides everything around it from screen readers, except live regions. "off" announces nothing.
        host.setAttribute('aria-live', 'off')
        return host
    })
    const { state: { rootElement: overlayRoot } } = useOverlayStack()
    const attachContent = useCallback((element: HTMLDivElement | null) => {
        if (element && contentHost) element.appendChild(contentHost)
    }, [contentHost])
    const attachOverlays = useCallback((element: HTMLDivElement | null) => {
        if (element && overlayHost) element.appendChild(overlayHost)
    }, [overlayHost])
    const isSheetOpen = state.isOpen && state.isLandscape
    const [isSheetPresent, setSheetPresent] = useState(isSheetOpen)
    if (isSheetOpen && !isSheetPresent) setSheetPresent(true)
    if (!state.isLandscape && isSheetPresent) setSheetPresent(false)
    const lastFocusedDetailRef = useRef<HTMLElement | null>(null)
    const previousLandscapeRef = useRef(state.isLandscape)

    useLayoutEffect(() => {
        if (!overlayHost || state.isLandscape) return
        overlayRoot?.appendChild(overlayHost)
        return () => overlayHost.remove()
    }, [overlayHost, overlayRoot, state.isLandscape])

    useLayoutEffect(() => {
        function rememberDetailFocus(event: FocusEvent) {
            if (event.target instanceof HTMLElement) lastFocusedDetailRef.current = event.target
        }

        contentHost?.addEventListener('focusin', rememberDetailFocus)
        overlayHost?.addEventListener('focusin', rememberDetailFocus)
        return () => {
            contentHost?.removeEventListener('focusin', rememberDetailFocus)
            overlayHost?.removeEventListener('focusin', rememberDetailFocus)
        }
    }, [contentHost, overlayHost])

    useLayoutEffect(() => {
        const detail = detailRef.current
        if (!state.isDesktopOpen || !detail) return
        const ownerDocument = detail.ownerDocument
        const previousFocus = ownerDocument.activeElement
        const opener = previousFocus instanceof HTMLElement && primaryRef.current?.contains(previousFocus) ? previousFocus : null
        detail.focus()

        return () => {
            const ownerWindow = ownerDocument.defaultView
            const isMovingToMobileDrawer = state.isOpen && ownerWindow !== null && ownerWindow.innerWidth < LANDSCAPE_BREAKPOINT
            if (isMovingToMobileDrawer) return

            const activeElement = ownerDocument.activeElement
            const focusWasInDetail = activeElement === ownerDocument.body || activeElement === ownerDocument.documentElement || detail.contains(activeElement)
            if (opener?.isConnected && focusWasInDetail) opener.focus({ preventScroll: true })
        }
    }, [detailRef, primaryRef, state.isDesktopOpen, state.isOpen])

    useLayoutEffect(() => {
        const previousIsLandscape = previousLandscapeRef.current
        previousLandscapeRef.current = state.isLandscape
        if (previousIsLandscape === state.isLandscape || !state.isOpen) return

        const focusTarget = lastFocusedDetailRef.current
        const ownerWindow = focusTarget?.ownerDocument.defaultView
        if (!focusTarget || !ownerWindow) return

        // The sheet takes focus on its first frame, so hand it back on the next one.
        let frameId = ownerWindow.requestAnimationFrame(() => {
            frameId = ownerWindow.requestAnimationFrame(() => {
                if (focusTarget.isConnected) focusTarget.focus({ preventScroll: true })
            })
        })

        return () => ownerWindow.cancelAnimationFrame(frameId)
    }, [state.isLandscape, state.isOpen])

    function handleSheetOpenChangeComplete(isSheetOpen: boolean) {
        if (!isSheetOpen) setSheetPresent(false)
    }

    const isPresent = state.isOpen || isSheetPresent

    return (
        <Drawer open={isSheetOpen} onOpenChangeComplete={handleSheetOpenChangeComplete} onOpenChange={actions.setOpen} mobileSide="bottom">
            {/* Keep the stable portal inside the drawer context so its dialogs dismiss first. */}
            {contentHost && isPresent && createPortal(<OverlayProvider rootElement={overlayHost}><RetainedContent isActive={state.isOpen}>{children}</RetainedContent></OverlayProvider>, contentHost)}
            {state.isLandscape ? (
                <Drawer.Portal>
                    <Drawer.Backdrop />
                    <Drawer.Panel aria-label={detailLabel} className={mobileSheetRecordPanelClassName}><div ref={attachContent} className="flex min-h-0 flex-1 flex-col">{!contentHost && children}</div></Drawer.Panel>
                    <div ref={attachOverlays} />
                </Drawer.Portal>
            ) : state.isOpen ? (
                <div
                    ref={detailRef}
                    aria-label={detailLabel}
                    className={cn('flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-primary outline-none animate-slide-in [--enter-x:1rem] [--enter-y:0]', className)}
                    role="region"
                    style={paneStyle}
                    tabIndex={-1}
                    {...props}
                >
                    <div ref={attachContent} className="flex min-h-0 flex-1 flex-col">{!contentHost && children}</div>
                </div>
            ) : null}
        </Drawer>
    )
}

function SplitPanelResizeHandle({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
    const { state, actions } = useSplitPanel()

    if (!state.isSplit) return null

    return (
        <ResizeHandle
            {...props}
            aria-label="Resize list and detail panels"
            className={className}
            isResizing={state.isResizing}
            maximum={state.maximumRatio * 100}
            minimum={state.minimumRatio * 100}
            value={state.primaryRatio * 100}
            valueText={`${Math.round(state.primaryRatio * 100)}% list, ${Math.round((1 - state.primaryRatio) * 100)}% details`}
            onReset={actions.resetRatio}
            onResizeAt={actions.resizeAt}
            onResizeBy={actions.resizeBy}
            onResizeToBoundary={actions.resizeToBoundary}
            onResizingChange={actions.setResizing}
        />
    )
}

function SplitPanelHeader({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
    return <OverlayHeader className={cn('h-14 gap-2', className)} {...props} />
}

function SplitPanelContent({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
    return <OverlayContent className={className} {...props} />
}

function SplitPanelFooter({ className, ...props }: OverlayFooterProps) {
    return <OverlayFooter className={className} {...props} />
}

function SplitPanelClose({ 'aria-label': ariaLabel = 'Close detail panel', ...props }: Omit<ComponentProps<typeof Button.Icon>, 'icon'>) {
    const { actions } = useSplitPanel()
    return <Button.Icon aria-label={ariaLabel} variant="ghost" icon={<Xmark />} {...props} onClick={actions.close} />
}

/** Pane body shown while the selected record is still loading: the header and close action are available immediately. */
function SplitPanelPending({ 'aria-label': closeLabel = 'Close detail panel' }: { 'aria-label'?: string }) {
    return (
        <>
            <SplitPanelHeader><SplitPanelClose aria-label={closeLabel} size="sm" /></SplitPanelHeader>
            <SplitPanelContent className="items-center justify-center"><DelayedVisibility><LoadingSpinner size="lg" /></DelayedVisibility></SplitPanelContent>
        </>
    )
}

export const SplitPanel = Object.assign(SplitPanelRoot, {
    Close: SplitPanelClose,
    Content: SplitPanelContent,
    Detail: SplitPanelDetail,
    Footer: SplitPanelFooter,
    Header: SplitPanelHeader,
    Pending: SplitPanelPending,
    Primary: SplitPanelPrimary,
    ResizeHandle: SplitPanelResizeHandle,
})
