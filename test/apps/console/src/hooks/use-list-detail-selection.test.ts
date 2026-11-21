import { beforeEach, expect, test, vi } from 'vitest'
import { HookRuntime, createMockReactModule } from '../../../broadcast/src/features/test-hook-runtime'
import { useListDetailSelection } from '../../../../../apps/console/src/hooks/use-list-detail-selection'

const router = vi.hoisted(() => ({ searchParams: new URLSearchParams(), navigationOptions: null as { replace?: boolean } | null }))
const setSearchParams = vi.hoisted(() => vi.fn((next: URLSearchParams, options?: { replace?: boolean }) => { router.searchParams = new URLSearchParams(next); router.navigationOptions = options ?? null }))

vi.mock('react', async importOriginal => ({ ...await importOriginal<typeof import('react')>(), ...createMockReactModule() }))
// React Router creates a new setSearchParams function whenever the URL changes.
vi.mock('react-router-dom', () => ({ useSearchParams: () => [router.searchParams, (next: URLSearchParams, options?: { replace?: boolean }) => setSearchParams(next, options)] }))

const items = [{ id: 'a' }, { id: 'b' }]
type Props = { list: readonly { id: string }[]; isLoading?: boolean }

function useSelection({ list, isLoading }: Props) {
    return useListDetailSelection(list, { isLoading })
}

function createHook() {
    return new HookRuntime(useSelection)
}

beforeEach(() => {
    router.searchParams = new URLSearchParams('filter=kept')
    router.navigationOptions = null
    setSearchParams.mockClear()
})

test('selecting pushes the record id and keeps other parameters', () => {
    const hook = createHook()
    hook.render({ list: items }).actions.select(items[1])
    expect(router.searchParams.get('selected')).toBe('b')
    expect(router.searchParams.get('filter')).toBe('kept')
    expect(router.navigationOptions).toBeNull()
    expect(hook.rerender().state.selectedItem).toEqual(items[1])
    hook.unmount()
})

test('closing replaces the entry and leaves other parameters in place', () => {
    router.searchParams = new URLSearchParams('selected=a&filter=kept')
    const hook = createHook()
    hook.render({ list: items }).actions.close()
    expect(router.searchParams.has('selected')).toBe(false)
    expect(router.searchParams.get('filter')).toBe('kept')
    expect(router.navigationOptions).toEqual({ replace: true })
    hook.unmount()
})

test('actions keep their identity when the selection changes so memoised rows do not re-render', () => {
    const hook = createHook()
    const first = hook.render({ list: items }).actions
    first.select(items[0])
    const second = hook.rerender().actions
    expect(second.select).toBe(first.select)
    expect(second.close).toBe(first.close)
    hook.unmount()
})

test('a deep-linked record opens its pane while the collection loads, then resolves from the list', () => {
    router.searchParams = new URLSearchParams('selected=b')
    const hook = createHook()
    const loading = hook.render({ list: [], isLoading: true }).state
    expect(loading).toMatchObject({ isOpen: true, isPending: true, selectedItem: null })
    const loaded = hook.render({ list: items, isLoading: false }).state
    expect(loaded).toMatchObject({ isOpen: true, isPending: false, selectedItem: items[1] })
    hook.unmount()
})

test('an unknown record stays closed once loading has finished', () => {
    router.searchParams = new URLSearchParams('selected=missing')
    const hook = createHook()
    expect(hook.render({ list: items, isLoading: false }).state).toMatchObject({ isOpen: false, isPending: false })
    hook.unmount()
})
