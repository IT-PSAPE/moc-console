import * as React from 'react'
import { expect, test, vi } from 'vitest'
import { createMockReactModule, HookRuntime } from '../../../../../apps/broadcast/src/features/test-hook-runtime'
import type { DrawerCloseGuard } from '../../../../../../packages/ui/src/components/overlays/drawer'

const closeGuardRef: { current: DrawerCloseGuard | null } = { current: null }

vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
vi.doMock('../../../../../../packages/ui/src/components/overlays/drawer', () => ({
    useDrawer: () => ({ meta: { closeGuardRef } }),
}))
const { useDrawerCloseGuard } = await import('../../../../../../packages/ui/src/components/overlays/use-drawer-close-guard')

test('registers the drawer close guard and releases it on unmount', () => {
    const guard = vi.fn()
    const runtime = new HookRuntime((props: { guard: DrawerCloseGuard }) => useDrawerCloseGuard(props.guard))

    runtime.render({ guard })
    expect(closeGuardRef.current).toBe(guard)

    runtime.unmount()
    expect(closeGuardRef.current).toBeNull()
})

test('an outdated guard cleanup leaves the replacement guard registered', () => {
    const first = vi.fn()
    const second = vi.fn()
    const runtime = new HookRuntime((props: { guard: DrawerCloseGuard }) => useDrawerCloseGuard(props.guard))

    runtime.render({ guard: first })
    runtime.render({ guard: second })

    expect(closeGuardRef.current).toBe(second)
})
