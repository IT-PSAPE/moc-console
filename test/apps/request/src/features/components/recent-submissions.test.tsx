import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test, vi } from 'vitest'
import { RecentSubmissions } from '../../../../../../apps/request/src/features/components/recent-submissions'

const items = [
  { code: 'BKG-123456ABCDEF', type: 'booking' as const, title: 'Camera kit', submittedAt: '2026-11-20T10:00:00.000Z' },
  { code: 'REQ-ABCDEF123456', type: 'request' as const, title: '', submittedAt: '2026-11-19T10:00:00.000Z' },
]

test('recent submissions list each title with its type and date, without the tracking code, and a remove control', () => {
  const markup = renderToStaticMarkup(createElement(RecentSubmissions, { items, onSelect: vi.fn(), onRemove: vi.fn() }))
  expect(markup).toContain('Recent')
  expect(markup).toContain('Camera kit')
  expect(markup).toContain('Equipment request')
  expect(markup).toContain('20 Nov')
  expect(markup).not.toContain('BKG-123456ABCDEF')
  expect(markup).toContain('aria-label="Remove Camera kit"')
  expect(markup).toContain('aria-label="Look up REQ-ABCDEF123456"')
})

test('nothing renders without remembered submissions', () => {
  expect(renderToStaticMarkup(createElement(RecentSubmissions, { items: [], onSelect: vi.fn(), onRemove: vi.fn() }))).toBe('')
})
