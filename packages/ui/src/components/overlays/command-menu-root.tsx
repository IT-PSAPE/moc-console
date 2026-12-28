import { Dialog as BaseDialog } from '@base-ui/react/dialog'
import { cn } from '@moc/utils/cn'
import { useMemo, type ReactNode } from 'react'
import { CommandMenuContext, type CommandMenuContextValue } from './command-menu-context'
import { backdropMotionClassName, topDialogMotionClassName } from './overlay-motion'
import { useOverlayStack } from './overlay-provider'

type CommandMenuRootProps = {
    children: ReactNode
    /** Names the dialog for assistive technology. */
    label: string
    initialFocus?: BaseDialog.Popup.Props['initialFocus']
    onOpenChange: (open: boolean) => void
    open: boolean
}

// A dialog that hosts a search field and a result list. Base UI's Dialog owns
// the focus trap, scroll lock, Escape and outside-press dismissal, and returns
// focus to whatever had it before the menu opened. Children mount only while
// the menu is open, so a body that loads data costs nothing while it is closed.
export function CommandMenuRoot({ children, initialFocus, label, onOpenChange, open }: CommandMenuRootProps) {
    const { state: overlayState } = useOverlayStack()
    const value = useMemo<CommandMenuContextValue>(() => ({
        state: { isOpen: open },
        actions: { close: () => onOpenChange(false) },
        meta: { label },
    }), [label, onOpenChange, open])

    return (
        <CommandMenuContext.Provider value={value}>
            <BaseDialog.Root open={open} onOpenChange={onOpenChange}>
                <BaseDialog.Portal container={overlayState.rootElement ?? undefined}>
                    <BaseDialog.Backdrop className={cn(backdropMotionClassName, 'z-overlay')} />
                    <BaseDialog.Viewport className="pointer-events-none fixed inset-0 z-overlay flex items-start justify-center overflow-hidden px-2 pb-2 pt-[12vh] landscape:pt-[max(0.5rem,env(safe-area-inset-top))]">
                        <BaseDialog.Popup
                            aria-label={label}
                            initialFocus={initialFocus}
                            className={cn(
                                'pointer-events-auto flex max-h-[min(36rem,calc(100dvh-1rem))] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-secondary bg-primary shadow-xl outline-none',
                                topDialogMotionClassName,
                            )}
                        >
                            {children}
                        </BaseDialog.Popup>
                    </BaseDialog.Viewport>
                </BaseDialog.Portal>
            </BaseDialog.Root>
        </CommandMenuContext.Provider>
    )
}
