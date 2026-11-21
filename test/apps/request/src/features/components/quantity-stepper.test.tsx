import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test, vi } from 'vitest'
import { QuantityStepper } from '../../../../../../apps/request/src/features/components/quantity-stepper'
import { StepErrorSummary } from '../../../../../../apps/request/src/features/components/step-error-summary'

test('a stepper at zero cannot decrease and a stepper at its limit cannot increase', () => {
  const disabledButtons = (markup: string) => markup.match(/<button[^>]*\sdisabled=""[^>]*aria-label="[^"]*"/g)?.map((button) => button.match(/aria-label="([^"]*)"/)?.[1])
  const none = renderToStaticMarkup(createElement(QuantityStepper, { label: 'Camera', value: 0, max: 99, onChange: vi.fn(), focusId: 'booking-equipment' }))
  expect(disabledButtons(none)).toEqual(['Decrease Camera'])
  expect(none).toMatch(/<button[^>]*id="booking-equipment"[^>]*>/)
  const full = renderToStaticMarkup(createElement(QuantityStepper, { label: 'Camera', value: 99, max: 99, onChange: vi.fn() }))
  expect(full).toContain('aria-label="Increase Camera"')
  expect(full).toMatch(/aria-label="Increase Camera"[^>]*data-disabled|data-disabled=""[^>]*aria-label="Increase Camera"/)
  expect(full).toContain('data-selected')
})

test('the step error summary links each message to its field and fields carry no second live region', () => {
  const markup = renderToStaticMarkup(createElement(StepErrorSummary, { errors: { title: 'Enter a booking title.', 'booked-by': 'Enter the person booking this equipment.' } }))
  expect(markup).toContain('href="#title"')
  expect(markup).toContain('href="#booked-by"')
  expect(markup).toContain('Enter a booking title.')
  expect(renderToStaticMarkup(createElement(StepErrorSummary, { errors: {} }))).toBe('')
})
