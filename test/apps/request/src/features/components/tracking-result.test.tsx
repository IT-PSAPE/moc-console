import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { TrackingResult } from '../../../../../../apps/request/src/features/components/tracking-result'
import type { TrackingBookingResult, TrackingRequestResult, TrackingVenueBookingResult } from '../../../../../../apps/request/src/types/tracking'

const booking: TrackingBookingResult = {
  id: 'booking', trackingCode: 'BKG-ABC123', title: 'Kit', type: 'booking', status: 'booked',
  bookedBy: 'Requester', checkedOutAt: '2099-11-30T14:00:00Z', expectedReturnAt: '2099-11-30T15:00:00Z',
  returnedAt: null, requestedEquipment: ['Camera', 'Microphone'], requestedEquipmentQuantities: { Camera: 2, Microphone: 1 }, otherEquipment: 'Bring spare cables.',
  items: [], createdAt: '2026-11-18T12:00:00Z', updatedAt: '2026-11-18T12:00:00Z',
}

test('public booking tracking shows requested gear and free text before inventory is allocated', () => {
  const markup = renderToStaticMarkup(createElement(TrackingResult, { data: booking }))
  expect(markup).toContain('Requested equipment')
  expect(markup).toContain('Camera \u00d72')
  expect(markup).toContain('Microphone')
  expect(markup).not.toContain('Microphone \u00d71')
  expect(markup).toContain('Bring spare cables.')
  expect(markup).toContain('Allocated equipment (0)')
  expect(markup).toContain('The equipment team has yet to allocate items.')
})

test('legacy allocated gear remains visible independently of requested labels', () => {
  const data = { ...booking, requestedEquipment: [], requestedEquipmentQuantities: {}, otherEquipment: '', items: [{ id: 'item', equipmentId: 'camera', equipmentName: 'Sony FX3', equipmentCategory: 'camera' }] }
  const markup = renderToStaticMarkup(createElement(TrackingResult, { data }))
  expect(markup).toContain('Allocated equipment (1)')
  expect(markup).toContain('Sony FX3')
  expect(markup).not.toContain('Requested equipment')
})

test('saved request tracking includes every submitted detail and event flow without entering edit mode', () => {
  const data: TrackingRequestResult = {
    ...booking, type: 'request', status: 'not_started', trackingCode: 'REQ-ABC123',
    requestedBy: 'Media team', category: 'video', categoryName: 'Video', dueDate: '2099-11-30T14:00:00Z',
    who: 'Camera operators', what: 'Record the service', whenText: 'Sunday morning',
    whereText: 'Main auditorium', why: 'Prepare the archive', how: 'Use the fixed cameras',
    flow: 'Set up\nRecord\nPack away',
  }
  const markup = renderToStaticMarkup(createElement(TrackingResult, { data }))
  for (const value of [data.who, data.what, data.whenText, data.whereText, data.why, data.how, data.flow]) {
    expect(markup).toContain(value)
  }
})

test('venue tracking shows the saved event and times in the venue zone', () => {
  const data: TrackingVenueBookingResult = {
    ...booking, type: 'venue_booking', trackingCode: 'VEN-ABC123', requestedBy: 'Media team',
    venueId: 'venue', venueName: 'Main hall', venueDescription: null,
    eventId: null, eventName: null, eventOther: 'Choir rehearsal', timeZone: 'America/New_York',
    startsAt: '2099-11-30T14:00:00Z', endsAt: '2099-11-30T15:00:00Z',
    slotStarts: ['2099-11-30T14:00:00Z'], recurrence: null, occurrences: [],
  }
  const markup = renderToStaticMarkup(createElement(TrackingResult, { data }))
  expect(markup).toContain('Choir rehearsal')
  expect(markup).toContain('09:00 GMT-5')
  expect(markup).toContain('10:00 GMT-5')
})

test('an unapproved venue booking tells the requester it awaits approval', () => {
  const data: TrackingVenueBookingResult = {
    ...booking, type: 'venue_booking', status: 'booked', trackingCode: 'VEN-ABC123', requestedBy: 'Media team',
    venueId: 'venue', venueName: 'Main hall', venueDescription: null,
    eventId: null, eventName: null, eventOther: 'Choir rehearsal', timeZone: 'UTC',
    startsAt: '2099-11-30T14:00:00Z', endsAt: '2099-11-30T15:00:00Z',
    slotStarts: ['2099-11-30T14:00:00Z'], recurrence: null, occurrences: [],
  }
  expect(renderToStaticMarkup(createElement(TrackingResult, { data }))).toContain('Awaiting approval')
  expect(renderToStaticMarkup(createElement(TrackingResult, { data: { ...data, status: 'approved' } }))).toContain('Approved')
})
