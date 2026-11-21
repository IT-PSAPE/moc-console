import { expect, test } from 'vitest'
import { formatRequestedEquipment, listRequestedEquipment } from '../../../../../packages/types/src/equipment/requested-equipment'
import { venueBookingPhaseLabel, venueBookingPublicPhaseLabel } from '../../../../../packages/types/src/venues/constants'

test('requested equipment defaults a missing quantity to one and marks only larger quantities', () => {
  const items = listRequestedEquipment(['Camera', 'Mixer'], { Camera: 2 })
  expect(items).toEqual([{ label: 'Camera', quantity: 2 }, { label: 'Mixer', quantity: 1 }])
  expect(items.map(formatRequestedEquipment)).toEqual(['Camera ×2', 'Mixer'])
  expect(listRequestedEquipment(undefined, undefined)).toEqual([])
})

test('only the requester wording changes for an unapproved venue booking', () => {
  expect(venueBookingPhaseLabel.booked).toBe('Booked')
  expect(venueBookingPublicPhaseLabel.booked).toBe('Awaiting approval')
  expect({ ...venueBookingPublicPhaseLabel, booked: 'Booked' }).toEqual(venueBookingPhaseLabel)
})
