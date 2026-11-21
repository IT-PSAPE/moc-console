import { describe, expect, test } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { Toggle } from '../../../../../../packages/ui/src/components/form/toggle'

function noop() {}

describe('Toggle', () => {
    test('has a visible focus ring, an off-state edge and a widened hit area', () => {
        const markup = renderToStaticMarkup(<Toggle checked={false} onChange={noop} aria-label="Notifications" />)

        expect(markup).toContain('focus-visible:outline-2')
        expect(markup).toContain('focus-visible:outline-border-brand')
        expect(markup).toContain('ring-border-primary')
        expect(markup).toContain('after:h-6')
        expect(markup).toContain('after:min-w-6')
    })

    test('drops the off-state edge once on', () => {
        const markup = renderToStaticMarkup(<Toggle checked onChange={noop} aria-label="Notifications" />)

        expect(markup).toContain('ring-transparent')
        expect(markup).not.toContain('ring-border-primary')
    })
})
