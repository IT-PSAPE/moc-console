import { beforeEach, describe, expect, test, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { ReactNode } from 'react'

type ChangeDetails = { reason: string }
type CapturedRoot = { open: boolean; disablePointerDismissal: boolean; onOpenChange: (nextOpen: boolean, details: ChangeDetails) => void }

const root: { current: CapturedRoot | null } = { current: null }

// Base UI lives in packages/ui/node_modules, so the mock targets that file instead of the bare specifier.
vi.doMock('../../../../../../packages/ui/node_modules/@base-ui/react/drawer/index.mjs', () => ({
    Drawer: {
        Root: (props: CapturedRoot & { children: ReactNode }) => {
            root.current = props
            return props.children
        },
    },
}))

const { Modal } = await import('../../../../../../packages/ui/src/components/overlays/modal')
const { useModal } = await import('../../../../../../packages/ui/src/components/overlays/modal-context')
type ModalContext = ReturnType<typeof useModal>

const modal: { current: ModalContext | null } = { current: null }

function Probe() {
    modal.current = useModal()
    return null
}

function renderModal(props: { onOpenChange: (nextOpen: boolean) => void; closeOnEscape?: boolean; closeOnBackdropClick?: boolean }): void {
    renderToStaticMarkup(<Modal open {...props}><Probe /></Modal>)
}

function press(reason: string): void {
    root.current?.onOpenChange(false, { reason })
}

beforeEach(() => {
    root.current = null
    modal.current = null
})

describe('Modal close routing', () => {
    test('Escape, backdrop press and the close action close an unguarded modal', () => {
        const onOpenChange = vi.fn()
        renderModal({ onOpenChange })

        press('escape-key')
        press('outside-press')
        modal.current?.actions.close()

        expect(onOpenChange).toHaveBeenCalledTimes(3)
        expect(onOpenChange).toHaveBeenCalledWith(false)
    })

    test('a registered close guard receives every close request instead of the modal closing', () => {
        const onOpenChange = vi.fn()
        const guard = vi.fn()
        renderModal({ onOpenChange })
        modal.current!.meta.closeGuardRef.current = guard

        press('escape-key')
        press('outside-press')
        press('swipe')
        modal.current?.actions.close()

        expect(guard).toHaveBeenCalledTimes(4)
        expect(onOpenChange).not.toHaveBeenCalled()
    })

    test('the guard decides: closing resumes once it is released', () => {
        const onOpenChange = vi.fn()
        renderModal({ onOpenChange })
        modal.current!.meta.closeGuardRef.current = vi.fn()
        modal.current!.meta.closeGuardRef.current = null

        press('escape-key')

        expect(onOpenChange).toHaveBeenCalledOnce()
    })

    test('closeOnEscape false suspends Escape only, and the guard is not asked', () => {
        const onOpenChange = vi.fn()
        const guard = vi.fn()
        renderModal({ onOpenChange, closeOnEscape: false })
        modal.current!.meta.closeGuardRef.current = guard

        press('escape-key')
        expect(guard).not.toHaveBeenCalled()
        expect(onOpenChange).not.toHaveBeenCalled()

        press('outside-press')
        expect(guard).toHaveBeenCalledOnce()
    })

    test('closeOnBackdropClick false ignores outside presses and turns pointer dismissal off', () => {
        const onOpenChange = vi.fn()
        renderModal({ onOpenChange, closeOnBackdropClick: false })

        press('outside-press')

        expect(onOpenChange).not.toHaveBeenCalled()
        expect(root.current?.disablePointerDismissal).toBe(true)
        press('escape-key')
        expect(onOpenChange).toHaveBeenCalledWith(false)
    })

    test('opening is never routed through the guard', () => {
        const onOpenChange = vi.fn()
        const guard = vi.fn()
        renderModal({ onOpenChange })
        modal.current!.meta.closeGuardRef.current = guard

        root.current?.onOpenChange(true, { reason: 'trigger-press' })

        expect(onOpenChange).toHaveBeenCalledWith(true)
        expect(guard).not.toHaveBeenCalled()
    })
})
