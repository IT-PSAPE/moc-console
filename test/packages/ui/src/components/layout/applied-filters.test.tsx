import { describe, expect, test } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { AppliedFilters } from '../../../../../../packages/ui/src/components/layout/applied-filters'

function noop() {}

describe('AppliedFilters', () => {
  test('takes no space while everything is shown', () => {
    expect(renderToStaticMarkup(<AppliedFilters filters={[]} />)).toBe('')
  })

  test('names each filter and what its button does', () => {
    const markup = renderToStaticMarkup(<AppliedFilters filters={[{ label: 'Overdue', onRemove: noop }, { label: 'Due from 1 Nov', onRemove: noop }]} />)
    expect(markup).toContain('aria-label="Applied filters"')
    expect(markup).toContain('aria-label="Remove filter: Overdue"')
    expect(markup).toContain('aria-label="Remove filter: Due from 1 Nov"')
  })
})
