import { beforeEach, describe, expect, test, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { ReactNode, RefObject } from 'react'

type ChangeDetails = { reason: string; event: Event; cancel: () => void }
type CapturedRoot = { open: boolean; disablePointerDismissal: boolean; swipeDirection: string; onOpenChange: (nextOpen: boolean, details: ChangeDetails) => void }
type CapturedTrigger = { nativeButton: boolean; render: ReactNode }

const root: { current: CapturedRoot | null } = { current: null }
const trigger: { current: CapturedTrigger | null } = { current: null }

// Base UI lives in packages/ui/node_modules, so the mock targets that file instead of the bare specifier.
vi.doMock('../../../../../../packages/ui/node_modules/@base-ui/react/drawer/index.mjs', () => ({
    Drawer: {
        Root: (props: CapturedRoot & { children: ReactNode }) => {
            root.current = props
            return props.children
        },
        Trigger: (props: CapturedTrigger) => {
            trigger.current = props
            return props.render
        },
    },
}))

const { Drawer, useDrawer } = await import('../../../../../../packages/ui/src/components/overlays/drawer')
type DrawerContext = ReturnType<typeof useDrawer>

const drawerRef: { current: DrawerContext | null } = { current: null }

function recordDrawerContext(context: DrawerContext): void {
    drawerRef.current = context
}

function Probe() {
    recordDrawerContext(useDrawer())
    return null
}

function openingTrigger(): HTMLElement {
    return { getBoundingClientRect: () => ({ left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 }) } as unknown as HTMLElement
}

function press(reason: string, event: Event = new Event('keydown')): { cancel: ReturnType<typeof vi.fn> } {
    const cancel = vi.fn()
    root.current?.onOpenChange(false, { reason, event, cancel })
    return { cancel }
}

beforeEach(() => {
    root.current = null
    trigger.current = null
    drawerRef.current = null
})

describe('Drawer dismissal', () => {
    test('Escape, outside press and the close action each report a close request', () => {
        const onOpenChange = vi.fn()
        renderToStaticMarkup(<Drawer open onOpenChange={onOpenChange}><Probe /></Drawer>)

        press('escape-key')
        press('outside-press', new Event('click'))
        drawerRef.current?.actions.close()

        expect(onOpenChange).toHaveBeenCalledTimes(3)
        expect(onOpenChange).toHaveBeenCalledWith(false)
    })

    test('closeOnEscape false keeps the drawer open on Escape only', () => {
        const onOpenChange = vi.fn()
        renderToStaticMarkup(<Drawer open closeOnEscape={false} onOpenChange={onOpenChange}><Probe /></Drawer>)

        press('escape-key')
        expect(onOpenChange).not.toHaveBeenCalled()

        press('outside-press', new Event('click'))
        expect(onOpenChange).toHaveBeenCalledWith(false)
    })

    test('closeOnBackdropClick false turns pointer dismissal off at the source', () => {
        renderToStaticMarkup(<Drawer open closeOnBackdropClick={false}><Probe /></Drawer>)

        expect(root.current?.disablePointerDismissal).toBe(true)
        expect(drawerRef.current?.meta.closeOnBackdropClick).toBe(false)
    })

    test('the release of the press that opened the drawer does not close it, so focus is not pulled back to its trigger', () => {
        const onOpenChange = vi.fn()
        const opener = openingTrigger()
        const triggerRef: RefObject<HTMLElement | null> = { current: opener }
        renderToStaticMarkup(<Drawer open onOpenChange={onOpenChange} triggerRef={triggerRef}><Probe /></Drawer>)
        const release = Object.assign(new Event('click'), { composedPath: () => [opener] })

        const { cancel } = press('outside-press', release)

        expect(cancel).toHaveBeenCalledOnce()
        expect(onOpenChange).not.toHaveBeenCalled()
    })

    test('a click elsewhere still dismisses a drawer that has a trigger', () => {
        const onOpenChange = vi.fn()
        const triggerRef: RefObject<HTMLElement | null> = { current: openingTrigger() }
        renderToStaticMarkup(<Drawer open onOpenChange={onOpenChange} triggerRef={triggerRef}><Probe /></Drawer>)

        const { cancel } = press('outside-press', Object.assign(new Event('click'), { composedPath: () => [] }))

        expect(cancel).not.toHaveBeenCalled()
        expect(onOpenChange).toHaveBeenCalledWith(false)
    })

    test('the side sets the swipe direction that dismisses it', () => {
        renderToStaticMarkup(<Drawer open side="left"><Probe /></Drawer>)
        expect(root.current?.swipeDirection).toBe('left')

        renderToStaticMarkup(<Drawer open side="bottom"><Probe /></Drawer>)
        expect(root.current?.swipeDirection).toBe('down')
    })

    test('Escape, outside press, swipe and close actions route through the registered guard', () => {
        const onOpenChange = vi.fn()
        const guard = vi.fn()
        renderToStaticMarkup(<Drawer open onOpenChange={onOpenChange}><Probe /></Drawer>)
        drawerRef.current!.meta.closeGuardRef.current = guard

        press('escape-key')
        press('outside-press', new Event('click'))
        press('swipe', new Event('touchend'))
        drawerRef.current?.actions.close()

        expect(guard).toHaveBeenCalledTimes(4)
        expect(onOpenChange).not.toHaveBeenCalled()
    })

    test('a guarded close can continue by setting the drawer open state directly', () => {
        const onOpenChange = vi.fn()
        const guard = vi.fn()
        renderToStaticMarkup(<Drawer open onOpenChange={onOpenChange}><Probe /></Drawer>)
        drawerRef.current!.meta.closeGuardRef.current = guard

        drawerRef.current?.actions.setOpen(false)

        expect(guard).not.toHaveBeenCalled()
        expect(onOpenChange).toHaveBeenCalledWith(false)
    })
})

describe('Drawer trigger', () => {
    test('renders the caller own button as the trigger so Base UI can return focus to it on close', () => {
        renderToStaticMarkup(<Drawer open={false}><Drawer.Trigger><button type="button">Open</button></Drawer.Trigger></Drawer>)

        expect(trigger.current?.nativeButton).toBe(true)
        expect(renderToStaticMarkup(<>{trigger.current?.render}</>)).toBe('<button type="button">Open</button>')
    })

    test('treats a non-button element as a non-native trigger', () => {
        renderToStaticMarkup(<Drawer open={false}><Drawer.Trigger><a href="/x">Open</a></Drawer.Trigger></Drawer>)

        expect(trigger.current?.nativeButton).toBe(false)
    })
})
