import { Toast as BaseToast } from '@base-ui/react/toast'
import { useCallback, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type UIEvent } from 'react'
import { useOverlayStack } from '../overlays/overlay-provider'
import { useFullscreenElement } from '../../hooks/use-fullscreen-element'
import { Toast } from './toast'
import './toast.css'
import type { ToastData } from './feedback-types'

export function ToastViewport() {
    const { toasts } = BaseToast.useToastManager<ToastData>()
    const { state } = useOverlayStack()
    const fullscreenElement = useFullscreenElement()
    const [viewportElement, setViewportElement] = useState<HTMLDivElement | null>(null)
    const wasAtBottom = useRef(true)
    const oldestFirstToasts = [...toasts].reverse()
    const toastSequence = oldestFirstToasts.map(toast => toast.id).join('|')

    const viewportRef = useCallback(function assignViewportRef(element: HTMLDivElement | null): void {
        setViewportElement(element)
    }, [])
    const keepViewportAtBottom = useCallback(function keepViewportAtBottom(): void {
        if (viewportElement && wasAtBottom.current) viewportElement.scrollTo({ top: viewportElement.scrollHeight })
    }, [viewportElement])

    useLayoutEffect(function keepNewestNotificationInView() {
        keepViewportAtBottom()
    }, [keepViewportAtBottom, toastSequence])

    useLayoutEffect(function followViewportHeightChanges() {
        if (!viewportElement) return
        const observer = new ResizeObserver(keepViewportAtBottom)
        observer.observe(viewportElement)
        return function stopObservingViewport(): void { observer.disconnect() }
    }, [keepViewportAtBottom, viewportElement])

    function renderToast(toast: BaseToast.Root.ToastObject<ToastData>) {
        return <Toast key={toast.id} toast={toast} />
    }

    function updateScrollPosition(event: UIEvent<HTMLDivElement>): void {
        const viewport = event.currentTarget
        wasAtBottom.current = viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop < 2
    }

    function focusOldestToast(event: ReactKeyboardEvent<HTMLDivElement>): void {
        if (event.key !== 'Tab' || event.shiftKey || event.target !== event.currentTarget) return
        const oldestToast = oldestFirstToasts.find(toast => toast.transitionStatus !== 'ending' && !toast.limited)
        if (!oldestToast?.ref?.current) return
        event.preventDefault()
        oldestToast.ref.current.focus()
    }

    const viewportClassName = 'feedback-toast-viewport pointer-events-auto fixed right-[max(1.5rem,env(safe-area-inset-right))] bottom-[max(1.5rem,env(safe-area-inset-bottom))] z-[10000] -mr-6 -mb-6 flex max-h-svh w-[25rem] max-w-full flex-col gap-3 overflow-y-auto overscroll-contain p-6 outline-none empty:hidden landscape:right-auto landscape:bottom-[max(calc(1rem+var(--bottom-navigation-height,0px)),env(safe-area-inset-bottom))] landscape:left-1/2 landscape:top-auto landscape:mr-0 landscape:-mb-4 landscape:max-h-[calc(40svh+2rem)] landscape:w-full landscape:max-w-[30rem] landscape:-translate-x-1/2 landscape:p-0 landscape:pt-[max(1rem,env(safe-area-inset-top))] landscape:pb-[max(1rem,env(safe-area-inset-bottom))] landscape:pl-[max(1rem,env(safe-area-inset-left))] landscape:pr-[max(1rem,env(safe-area-inset-right))]'

    if (!state.rootElement) return null

    // Keep shadows inside the scroll area while preserving the cards' screen insets.
    return (
        <BaseToast.Portal container={fullscreenElement ?? state.rootElement}>
            <BaseToast.Viewport ref={viewportRef} className={viewportClassName} onScroll={updateScrollPosition} onKeyDown={focusOldestToast}>
                {oldestFirstToasts.map(renderToast)}
            </BaseToast.Viewport>
        </BaseToast.Portal>
    )
}
