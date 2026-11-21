import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, test, vi } from 'vitest'
import { InlineEditableText } from '../../../../../../packages/ui/src/components/form/inline-editable-text'

describe('inline editor accessible names', () => {
    test('names an active editor from the explicit semantic label', () => {
        const markup = renderToStaticMarkup(<InlineEditableText value="A title" onSave={vi.fn()} ariaLabel="Request title" autoEdit />)
        expect(markup).toMatch(/<input[^>]*aria-label="Request title"/)
    })

    test('preserves the aria-label contract and supplies a nonempty fallback', () => {
        const legacy = renderToStaticMarkup(<InlineEditableText value="A title" onSave={vi.fn()} aria-label="Section name" autoEdit />)
        const fallback = renderToStaticMarkup(<InlineEditableText value="A title" onSave={vi.fn()} autoEdit />)
        expect(legacy).toMatch(/<input[^>]*aria-label="Section name"/)
        expect(fallback).toMatch(/<input[^>]*aria-label="Text"/)
    })

    test('preserves the semantic read-action name when full text is displayed', () => {
        const markup = renderToStaticMarkup(<InlineEditableText value="A long request title" onSave={vi.fn()} ariaLabel="Request title" wrap />)
        expect(markup).toMatch(/<button[^>]*aria-label="Edit Request title"/)
        expect(markup).toContain('A long request title')
    })
})
