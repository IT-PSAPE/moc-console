import { describe, expect, test } from 'vitest'
import { computeSlotRangeSelection, getDateSlotPickerSlotClassName } from '../../../../../../packages/ui/src/components/form/date-slot-picker'

describe('DateSlotPicker.Slot', () => {
  test('adds the brand hover treatment only to available unselected slots', () => {
    const availableClassName = getDateSlotPickerSlotClassName(true, false)
    const selectedClassName = getDateSlotPickerSlotClassName(true, true)
    const unavailableClassName = getDateSlotPickerSlotClassName(false, false)

    expect(availableClassName).toContain('hover:border-brand/40')
    expect(availableClassName).toContain('hover:bg-brand_solid/10')
    expect(selectedClassName).not.toContain('hover:border-brand/40')
    expect(selectedClassName).not.toContain('hover:bg-brand_solid/10')
    expect(unavailableClassName).not.toContain('hover:border-brand/40')
    expect(unavailableClassName).not.toContain('hover:bg-brand_solid/10')
  })
})

describe('computeSlotRangeSelection', () => {
  const slots = ['14:00', '15:00', '16:00', '17:00'].map((id) => ({ id, label: id, available: id !== '15:00' }))

  test('extends one selected slot to a second free slot', () => {
    expect(computeSlotRangeSelection(slots, ['16:00'], '17:00')).toEqual(['16:00', '17:00'])
  })

  test('starts again at the clicked slot when a taken slot is in between', () => {
    expect(computeSlotRangeSelection(slots, ['14:00'], '16:00')).toEqual(['16:00'])
  })

  test('ignores a taken slot and clears the only selected one', () => {
    expect(computeSlotRangeSelection(slots, ['14:00'], '15:00')).toEqual(['14:00'])
    expect(computeSlotRangeSelection(slots, ['14:00'], '14:00')).toEqual([])
  })
})
