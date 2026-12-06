import { expect, test, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { ReactNode } from 'react'

type PartProps = { children: ReactNode; className?: string; [key: string]: unknown }
const viewportClasses: string[] = []
const popupClasses: string[] = []

function Viewport({ children, className }: PartProps) {
    viewportClasses.push(className ?? '')
    return children
}

function Popup({ children, className }: PartProps) {
    popupClasses.push(className ?? '')
    return children
}

vi.doMock('../../../../../../packages/ui/node_modules/@base-ui/react/drawer/index.mjs', () => ({
    Drawer: {
        Root: ({ children }: PartProps) => children,
        Viewport,
        Popup,
    },
}))

const { Modal } = await import('../../../../../../packages/ui/src/components/overlays/modal')
const { Drawer } = await import('../../../../../../packages/ui/src/components/overlays/drawer')

test('modal viewport and panel account for the virtual keyboard inset', () => {
    viewportClasses.length = 0
    popupClasses.length = 0

    renderToStaticMarkup(<Modal open><Modal.Positioner><Modal.Panel><span>Editor</span></Modal.Panel></Modal.Positioner></Modal>)

    expect(viewportClasses[0]).toContain('bottom-[var(--drawer-keyboard-inset,0px)]')
    expect(popupClasses[0]).toContain('max-h-[calc(100dvh-var(--drawer-keyboard-inset,0px)-1rem)]')
})

test('bottom drawer uses the keyboard inset when sizing its available height', () => {
    viewportClasses.length = 0
    popupClasses.length = 0

    renderToStaticMarkup(<Drawer open side="bottom"><Drawer.Panel aria-label="Edit details"><span>Editor</span></Drawer.Panel></Drawer>)

    expect(viewportClasses[0]).toContain('bottom-[var(--drawer-keyboard-inset,0px)]')
    expect(popupClasses[0]).toContain('bottom-[var(--drawer-keyboard-inset,0px)]')
    expect(popupClasses[0]).toContain('max-h-[min(80dvh,calc(100dvh-var(--drawer-keyboard-inset,0px)-1rem))]')
})
