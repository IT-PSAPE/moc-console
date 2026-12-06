import { describe, expect, test } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { CollectionToolbar } from '../../../../../../packages/ui/src/components/layout/collection-toolbar'

describe('CollectionToolbar.FilterButton', () => {
  test('shows no count at zero and keeps the plain accessible name', () => {
    const markup = renderToStaticMarkup(<CollectionToolbar.FilterButton icon={<i />} aria-label="Filter items">Filter</CollectionToolbar.FilterButton>)
    expect(markup).toContain('aria-label="Filter items"')
    expect(markup).not.toContain('aria-description')
    expect(markup).not.toContain('pointer-events-none')
  })

  test('shows the number of non-default filters and announces it', () => {
    const markup = renderToStaticMarkup(<CollectionToolbar.FilterButton icon={<i />} count={2} aria-label="Filter items">Filter</CollectionToolbar.FilterButton>)
    expect(markup).toContain('aria-label="Filter items"')
    expect(markup).toContain('aria-description="2 active"')
    expect(markup).toContain('>2<')
  })
})
