import { describe, expect, test } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { FormField } from '../../../../../../packages/ui/src/components/form/form-field'
import { Input } from '../../../../../../packages/ui/src/components/form/input'
import { TextArea } from '../../../../../../packages/ui/src/components/form/text-area'

function noop() {}

describe('FormField', () => {
    test('hides the decorative required marker from assistive technology', () => {
        const markup = renderToStaticMarkup(<FormField label="Title" required><Input aria-label="Title" /></FormField>)

        expect(markup).toMatch(/<span[^>]*aria-hidden="true"[^>]*>\*<\/span>/)
    })

    test('renders the error slot as a single alert with no extra live region', () => {
        const markup = renderToStaticMarkup(<FormField label="Title"><Input /><FormField.Error>Enter a title.</FormField.Error></FormField>)

        expect(markup).toContain('role="alert"')
        expect(markup).toContain('Enter a title.')
        expect(markup).not.toContain('aria-live')
    })

    test('renders the hint slot as a paragraph', () => {
        const markup = renderToStaticMarkup(<FormField label="Title"><Input /><FormField.Hint>Shown on the schedule.</FormField.Hint></FormField>)

        expect(markup).toMatch(/<p[^>]*>Shown on the schedule\.<\/p>/)
    })

    test('a textarea renders as a native textarea carrying its value and rows', () => {
        const markup = renderToStaticMarkup(<FormField label="Notes"><TextArea aria-label="Notes" value="Hello" rows={4} onChange={noop} /></FormField>)

        expect(markup).toMatch(/<textarea[^>]*rows="4"[^>]*>Hello<\/textarea>/)
    })

    test('slots refuse to render outside a FormField', () => {
        expect(() => renderToStaticMarkup(<FormField.Error>Orphan</FormField.Error>)).toThrow(/within a FormField/)
    })
})
