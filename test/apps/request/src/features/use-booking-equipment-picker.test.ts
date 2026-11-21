import { expect, test, vi } from 'vitest'
import { HookRuntime, createMockReactModule } from '../../../broadcast/src/features/test-hook-runtime'

vi.doMock('react', createMockReactModule)
const { useBookingEquipmentPicker } = await import('../../../../../apps/request/src/features/hooks/use-booking-equipment-picker')
type Options = Parameters<typeof useBookingEquipmentPicker>[0]

test('equipment choices retain unknown selected labels and remove duplicates', () => {
  const runtime = new HookRuntime(useBookingEquipmentPicker)
  const result = runtime.render({ options: ['Camera', 'Speaker'], selected: ['Tripod', 'Camera'], otherEquipment: '', onOtherChange: vi.fn(), onToggle: vi.fn() })
  expect(result.state.equipmentOptions).toEqual(['Camera', 'Speaker', 'Tripod'])
  runtime.unmount()
})

test('newly loaded Other text stays visible while an explicit clear removes the value and disclosure', () => {
  const onOtherChange = vi.fn()
  const runtime = new HookRuntime(useBookingEquipmentPicker)
  const initial: Options = { options: ['Camera'], selected: [], otherEquipment: '', onOtherChange, onToggle: vi.fn() }
  expect(runtime.render(initial).state.isOtherOpen).toBe(false)
  const loaded = { ...initial, otherEquipment: 'Remote tripod' }
  expect(runtime.render(loaded).state.isOtherOpen).toBe(true)
  runtime.result!.actions.changeOther({ target: { value: '' } } as import('react').ChangeEvent<HTMLTextAreaElement>)
  expect(runtime.render(initial).state.isOtherOpen).toBe(true)
  runtime.result!.actions.toggleOther()
  expect(onOtherChange).toHaveBeenLastCalledWith('')
  expect(runtime.render(initial).state.isOtherOpen).toBe(false)
  runtime.result!.actions.toggleOther()
  expect(runtime.rerender().state.isOtherOpen).toBe(true)
  runtime.unmount()
})
