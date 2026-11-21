import * as React from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createMockReactModule, HookRuntime } from '../../../../apps/broadcast/src/features/test-hook-runtime'

vi.doMock('react', () => ({ ...React, ...createMockReactModule(), useId: () => 'managed-field' }))
const { useManagedOptionPickerState } = await import('../../../../../packages/ui/src/components/form/use-managed-option-picker')

type Option = { id: string; label: string; active: boolean }
const initial: Option = { id: 'one', label: 'One', active: true }
const options = [initial]
function key(option: Option): string { return option.id }
function label(option: Option): string { return option.label }
const onValueChange = vi.fn()

function mount(overrides: Partial<Parameters<typeof useManagedOptionPickerState<Option>>[0]> = {}) {
  const runtime = new HookRuntime(useManagedOptionPickerState<Option>)
  runtime.render({ options, value: 'one', onValueChange, getOptionKey: key, getOptionLabel: label, label: 'Type', placeholder: 'Choose type', ...overrides })
  runtime.rerender().contextValue.actions.changeOpen(true)
  return runtime
}
async function settle(): Promise<void> { for (let index = 0; index < 8; index += 1) await Promise.resolve() }

beforeEach(() => { vi.clearAllMocks(); vi.stubGlobal('requestAnimationFrame', vi.fn()) })
afterEach(() => vi.unstubAllGlobals())

test('failed create retains the searched name and retries the same operation locally', async () => {
  const created = { id: 'two', label: 'New type', active: true }
  const onCreate = vi.fn().mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce(created)
  const runtime = mount({ onCreate })
  runtime.rerender().contextValue.actions.changeQuery('  New type  ')
  runtime.rerender().contextValue.actions.create()
  await settle()
  expect(runtime.rerender().contextValue.state).toMatchObject({ open: true, query: '  New type  ', busy: false, operationError: { title: 'Could not create option', description: 'Offline' } })
  expect(onValueChange).not.toHaveBeenCalled()
  runtime.rerender().contextValue.actions.retryOperation()
  await settle()
  expect(onCreate.mock.calls).toEqual([['New type'], ['New type']])
  expect(onValueChange).toHaveBeenCalledExactlyOnceWith(created)
  expect(runtime.rerender().contextValue.state).toMatchObject({ open: false, query: 'New type', operationError: null })
  runtime.unmount()
})

test('failed rename retains its name editor and can be saved again', async () => {
  const onRename = vi.fn().mockRejectedValueOnce(new Error('Try this rename again')).mockResolvedValueOnce({ ...initial, label: 'Renamed' })
  const runtime = mount({ onRename })
  runtime.rerender().contextValue.actions.openRename(initial)
  runtime.rerender().contextValue.actions.changeRenameLabel({ currentTarget: { value: 'Renamed' } } as React.ChangeEvent<HTMLInputElement>)
  runtime.rerender().contextValue.actions.rename()
  await settle()
  expect(runtime.rerender().contextValue.state).toMatchObject({ renameOption: initial, renameLabel: 'Renamed', operationError: { title: 'Could not rename option', description: 'Try this rename again' } })
  runtime.rerender().contextValue.actions.rename()
  await settle()
  expect(onRename).toHaveBeenCalledTimes(2)
  expect(onValueChange).toHaveBeenCalledExactlyOnceWith({ ...initial, label: 'Renamed' })
  expect(runtime.rerender().contextValue.state.renameOption).toBeNull()
  runtime.unmount()
})

test('failed activation preserves the selected value and exposes a retry for that same intent', async () => {
  const onActiveChange = vi.fn().mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce({ ...initial, active: false })
  const runtime = mount({ onActiveChange })
  runtime.rerender().contextValue.actions.changeActive(initial, false)
  await settle()
  expect(onValueChange).not.toHaveBeenCalled()
  expect(runtime.rerender().contextValue.state.operationError?.title).toBe('Could not update option')
  runtime.rerender().contextValue.actions.retryOperation()
  await settle()
  expect(onActiveChange.mock.calls).toEqual([[initial, false], [initial, false]])
  expect(onValueChange).toHaveBeenCalledExactlyOnceWith({ ...initial, active: false })
  runtime.unmount()
})

test.each(['close', 'unmount'])('late create completion after %s cannot change a different selection', async (end) => {
  let resolve: (option: Option) => void = () => undefined
  const onCreate = vi.fn(() => new Promise<Option>(complete => { resolve = complete }))
  const runtime = mount({ onCreate })
  runtime.rerender().contextValue.actions.changeQuery('New type')
  const actions = runtime.rerender().contextValue.actions
  actions.create()
  actions.create()
  expect(onCreate).toHaveBeenCalledOnce()
  if (end === 'close') runtime.rerender().contextValue.actions.changeOpen(false)
  else runtime.unmount()
  resolve({ id: 'two', label: 'New type', active: true })
  await settle()
  expect(onValueChange).not.toHaveBeenCalled()
  if (end === 'close') expect(runtime.rerender().contextValue.state).toMatchObject({ open: false, busy: false, operationError: null })
  runtime.unmount()
})
