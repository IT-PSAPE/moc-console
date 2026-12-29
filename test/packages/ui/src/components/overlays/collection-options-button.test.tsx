import { describe, expect, test } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { CollectionOptions } from '../../../../../../packages/ui/src/components/overlays/collection-options'

function noop() {}

function render(count: number): string {
  return renderToStaticMarkup(
    <CollectionOptions.Root hasChanges={count > 0} onReset={noop}>
      <CollectionOptions.Button aria-label="Item options" count={count} />
    </CollectionOptions.Root>,
  )
}

describe('CollectionOptions.Button', () => {
  test('shows no count while nothing narrows the collection', () => {
    const markup = render(0)
    expect(markup).toContain('aria-label="Item options"')
    expect(markup).not.toContain('aria-description')
    expect(markup).not.toContain('pointer-events-none')
  })

  test('shows how many filters apply and announces it', () => {
    const markup = render(2)
    expect(markup).toContain('aria-label="Item options"')
    expect(markup).toContain('aria-description="2 active"')
    expect(markup).toContain('>2<')
  })
})
