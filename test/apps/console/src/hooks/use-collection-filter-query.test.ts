import { beforeEach, expect, test, vi } from 'vitest'
import { HookRuntime, createMockReactModule } from '../../../broadcast/src/features/test-hook-runtime'
import { useCollectionFilterQuery } from '../../../../../apps/console/src/hooks/use-collection-filter-query'

// React Router renders a location after the event handler returns. `rendered` is what the hook sees
// until the test commits; `url` is where the router has actually navigated.
const router = vi.hoisted(() => ({ rendered: new URLSearchParams(), url: new URLSearchParams() }))

vi.mock('react', async importOriginal => ({ ...await importOriginal<typeof import('react')>(), ...createMockReactModule() }))
vi.mock('react-router-dom', () => ({ useSearchParams: () => [router.rendered, (next: URLSearchParams) => { router.url = new URLSearchParams(next) }] }))

const keys = ['start', 'end', 'status']

function createHook(scope?: string) {
    return new HookRuntime(() => useCollectionFilterQuery(keys, scope))
}

function commit(hook: HookRuntime<undefined, ReturnType<typeof useCollectionFilterQuery>>) {
    router.rendered = new URLSearchParams(router.url)
    return hook.render(undefined)
}

beforeEach(() => {
    router.rendered = new URLSearchParams()
    router.url = new URLSearchParams()
})

test('a second update before the first renders keeps the first change', () => {
    const hook = createHook()
    const { update } = hook.render(undefined)
    update({ start: '2026-11-18' })
    update({ end: '2026-11-20' })
    expect(router.url.get('start')).toBe('2026-11-18')
    expect(router.url.get('end')).toBe('2026-11-20')
    hook.unmount()
})

test('clearing two filters before the first render clears both', () => {
    router.rendered = new URLSearchParams('start=2026-11-18&end=2026-11-18')
    router.url = new URLSearchParams(router.rendered)
    const hook = createHook()
    const { update } = hook.render(undefined)
    update({ start: null })
    update({ end: null })
    expect(router.url.toString()).toBe('')
    hook.unmount()
})

test('an update after the location renders builds on the rendered location', () => {
    const hook = createHook()
    hook.render(undefined).update({ start: '2026-11-18' })
    router.url = new URLSearchParams('start=2026-11-18&other=changed')
    const { update } = commit(hook)
    update({ end: '2026-11-20' })
    expect(router.url.toString()).toBe('start=2026-11-18&other=changed&end=2026-11-20')
    hook.unmount()
})

test('a scoped update after a workspace change drops the previous workspace filters once', () => {
    router.rendered = new URLSearchParams('filterScope=other&start=2026-11-18')
    router.url = new URLSearchParams(router.rendered)
    const hook = createHook('current')
    const { update } = hook.render(undefined)
    update({ status: 'completed' })
    update({ end: '2026-11-20' })
    expect(router.url.get('filterScope')).toBe('current')
    expect(router.url.get('start')).toBeNull()
    expect(router.url.get('status')).toBe('completed')
    expect(router.url.get('end')).toBe('2026-11-20')
    hook.unmount()
})
