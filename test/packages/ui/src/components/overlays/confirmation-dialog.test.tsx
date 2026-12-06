import * as React from 'react'
import { beforeEach, expect, test, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { ReactElement, ReactNode } from 'react'

type RootProps = { children: ReactNode; open: boolean; onOpenChange: (open: boolean) => void }
const root: { current: RootProps | null } = { current: null }

function RenderPart({ children, render, ...props }: { children?: ReactNode; render?: ReactElement; [key: string]: unknown }) {
    if (render) return React.cloneElement(render, props, children)
    return <div {...props}>{children}</div>
}

vi.doMock('../../../../../../packages/ui/node_modules/@base-ui/react/alert-dialog/index.mjs', () => ({
    AlertDialog: {
        Root: (props: RootProps) => { root.current = props; return props.children },
        Portal: ({ children }: { children: ReactNode }) => children,
        Backdrop: RenderPart,
        Viewport: RenderPart,
        Popup: RenderPart,
        Title: RenderPart,
        Description: RenderPart,
        Close: RenderPart,
    },
}))

const { ConfirmationDialog } = await import('../../../../../../packages/ui/src/components/overlays/confirmation-dialog')
const { OverlayProvider } = await import('../../../../../../packages/ui/src/components/overlays/overlay-provider')

function renderDialog(overrides: Partial<React.ComponentProps<typeof ConfirmationDialog>> = {}): string {
    return renderToStaticMarkup(
        <OverlayProvider>
            <ConfirmationDialog
                open
                onOpenChange={vi.fn()}
                onConfirm={vi.fn()}
                title="Delete stream?"
                description="The stream will be deleted."
                confirmLabel="Delete stream"
                {...overrides}
            />
        </OverlayProvider>,
    )
}

beforeEach(() => { root.current = null })

test('keeps a confirming destructive action open until its result is known', () => {
    const onOpenChange = vi.fn()
    renderDialog({ isConfirming: true, onOpenChange })

    root.current?.onOpenChange(false)

    expect(onOpenChange).not.toHaveBeenCalled()
})

test('announces confirmation failures inside the still-open dialog', () => {
    const markup = renderDialog({ errorText: 'The delete could not be confirmed. Refresh and review the stream.' })

    expect(markup).toContain('role="alert"')
    expect(markup).toContain('aria-live="assertive"')
    expect(markup).toContain('The delete could not be confirmed. Refresh and review the stream.')
})
