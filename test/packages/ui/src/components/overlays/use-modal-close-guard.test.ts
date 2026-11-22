import * as React from 'react'
import { expect, test, vi } from 'vitest'
import { createMockReactModule, HookRuntime } from '../../../../../apps/broadcast/src/features/test-hook-runtime'
import type { ModalCloseGuard } from '../../../../../../packages/ui/src/components/overlays/modal-context'

const closeGuardRef: { current: ModalCloseGuard | null } = { current: null }

vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
vi.doMock('../../../../../../packages/ui/src/components/overlays/modal-context', () => ({
    useModal: () => ({ meta: { closeGuardRef } }),
}))
const { useModalCloseGuard } = await import('../../../../../../packages/ui/src/components/overlays/use-modal-close-guard')

test('registers its guard with the modal and releases it on unmount', () => {
    const guard = vi.fn()
    const runtime = new HookRuntime((props: { guard: ModalCloseGuard }) => useModalCloseGuard(props.guard))

    runtime.render({ guard })
    expect(closeGuardRef.current).toBe(guard)

    runtime.unmount()
    expect(closeGuardRef.current).toBeNull()
})

test('a newer guard replaces the old one and the old cleanup leaves the newer guard alone', () => {
    const first = vi.fn()
    const second = vi.fn()
    const runtime = new HookRuntime((props: { guard: ModalCloseGuard }) => useModalCloseGuard(props.guard))

    runtime.render({ guard: first })
    runtime.render({ guard: second })

    expect(closeGuardRef.current).toBe(second)
})
