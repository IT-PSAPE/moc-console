import { expect, test, vi } from 'vitest'
import { HookRuntime, createMockReactModule } from '../../../broadcast/src/features/test-hook-runtime'

vi.doMock('react', createMockReactModule)
const { useBookingEquipmentPicker } = await import('../../../../../apps/request/src/features/hooks/use-booking-equipment-picker')
type Options = Parameters<typeof useBookingEquipmentPicker>[0]

test('equipment choices retain unknown selected labels and remove duplicates', () => {
  const runtime = new HookRuntime(useBookingEquipmentPicker)
  const result = runtime.render({ options: ['Camera', 'Speaker'], selected: ['Tripod', 'Camera'], otherEquipment: '', onOtherChange: vi.fn(), onQuantityChange: vi.fn() })
  expect(result.state.equipmentOptions).toEqual(['Camera', 'Speaker', 'Tripod'])
  runtime.unmount()
})

test('newly loaded Other text stays visible while an explicit clear removes the value and disclosure', () => {
  const onOtherChange = vi.fn()
  const runtime = new HookRuntime(useBookingEquipmentPicker)
  const initial: Options = { options: ['Camera'], selected: [], otherEquipment: '', onOtherChange, onQuantityChange: vi.fn() }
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

test('announces only the row that changed through one shared message and still reports the change', () => {
  const onQuantityChange = vi.fn()
  const runtime = new HookRuntime(useBookingEquipmentPicker)
  const options: Options = { options: ['Camera', 'Speaker'], selected: [], otherEquipment: '', onOtherChange: vi.fn(), onQuantityChange }
  expect(runtime.render(options).state.announcement).toBe('')

  runtime.result!.actions.changeQuantity('Camera', 1)
  expect(runtime.render(options).state.announcement).toBe('Camera: 1')
  expect(onQuantityChange).toHaveBeenLastCalledWith('Camera', 1)

  runtime.result!.actions.changeQuantity('Speaker', 2)
  expect(runtime.render(options).state.announcement).toBe('Speaker: 2')

  runtime.result!.actions.changeQuantity('Speaker', 1)
  expect(runtime.render(options).state.announcement).toBe('Speaker: 1')
  runtime.unmount()
})
