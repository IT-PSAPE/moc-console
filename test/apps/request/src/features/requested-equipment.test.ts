import { describe, expect, test } from 'vitest'
import { getEquipmentQuantity, normalizeEquipmentQuantities, setEquipmentQuantity } from '../../../../../apps/request/src/features/requested-equipment'
import { getEmptyBookingDraft, restoreBookingDraft } from '../../../../../apps/request/src/data/submission-draft-values'

describe('requested equipment quantities', () => {
  test('stepping up adds the type, stepping to zero removes it, and neighbours keep their counts', () => {
    let data = getEmptyBookingDraft()
    data = setEquipmentQuantity(data, 'Camera', 1)
    data = setEquipmentQuantity(data, 'Camera', 2)
    data = setEquipmentQuantity(data, 'Speaker', 1)
    expect(data.requestedEquipment).toEqual(['Camera', 'Speaker'])
    expect(data.requestedEquipmentQuantities).toEqual({ Camera: 2, Speaker: 1 })
    expect(getEquipmentQuantity(data, 'Camera')).toBe(2)
    data = setEquipmentQuantity(data, 'Camera', 0)
    expect(data.requestedEquipment).toEqual(['Speaker'])
    expect(data.requestedEquipmentQuantities).toEqual({ Speaker: 1 })
    expect(getEquipmentQuantity(data, 'Camera')).toBe(0)
  })

  test('quantities stay within whole numbers from zero to ninety-nine', () => {
    const data = getEmptyBookingDraft()
    expect(setEquipmentQuantity(data, 'Camera', 500).requestedEquipmentQuantities).toEqual({ Camera: 99 })
    expect(setEquipmentQuantity(data, 'Camera', -3).requestedEquipment).toEqual([])
    expect(setEquipmentQuantity(data, 'Camera', 2.9).requestedEquipmentQuantities).toEqual({ Camera: 2 })
  })

  test('older records and drafts without quantities count each type once', () => {
    expect(normalizeEquipmentQuantities(['Camera', 'Mixer'], undefined)).toEqual({ Camera: 1, Mixer: 1 })
    expect(normalizeEquipmentQuantities(['Camera'], { Camera: 3, Speaker: 4, Mixer: 'x' })).toEqual({ Camera: 3 })
    const legacy = { title: 'Kit', requestedEquipment: ['Camera'], otherEquipment: '', bookedBy: 'A', checkedOutAt: '', expectedReturnAt: '' } as Parameters<typeof restoreBookingDraft>[0]
    expect(restoreBookingDraft(legacy).requestedEquipmentQuantities).toEqual({ Camera: 1 })
  })
})
