import { describe, expect, test } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { Button } from '../../../../../../packages/ui/src/components/controls/button'

describe('icon-only buttons', () => {
    test('keep their aria-label as the accessible name while gaining a tooltip trigger', () => {
        const markup = renderToStaticMarkup(<Button.Icon aria-label="Delete item" icon={<span />} />)

        expect(markup).toContain('aria-label="Delete item"')
        expect(markup).toContain('type="button"')
    })

    test('link variants keep the link role', () => {
        const markup = renderToStaticMarkup(<Button.IconLink aria-label="Open record" icon={<span />} render={<a href="/record" />} />)

        expect(markup).toContain('aria-label="Open record"')
        expect(markup).toContain('role="link"')
    })
})
