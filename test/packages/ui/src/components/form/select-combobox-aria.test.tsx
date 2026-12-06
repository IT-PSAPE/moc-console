import { describe, expect, test } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { OverlayProvider } from '../../../../../../packages/ui/src/components/overlays/overlay-provider'
import { Combobox } from '../../../../../../packages/ui/src/components/form/combobox'
import { Select } from '../../../../../../packages/ui/src/components/form/select'

type Option = { label: string; value: string }

const options: Option[] = [{ label: 'Audio', value: 'audio' }, { label: 'Video', value: 'video' }]

function renderSelect(props: { open?: boolean; value?: string; 'aria-invalid'?: boolean; disabled?: boolean }): string {
    return renderToStaticMarkup(
        <OverlayProvider>
            <Select.Root items={options} name="kind" open={props.open} value={props.value} disabled={props.disabled}>
                <Select.Trigger aria-label="Kind" aria-invalid={props['aria-invalid']} placeholder="Choose a kind" />
                <Select.Content>{options.map((option) => <Select.Item key={option.value} value={option.value}>{option.label}</Select.Item>)}</Select.Content>
            </Select.Root>
        </OverlayProvider>,
    )
}

function renderCombobox(props: { open?: boolean; defaultValue?: Option | null }): string {
    return renderToStaticMarkup(
        <OverlayProvider>
            <Combobox.Root items={options} open={props.open} defaultValue={props.defaultValue ?? null}>
                <Combobox.Field aria-label="Find a kind" placeholder="Search kinds" />
                <Combobox.Content>{(option: Option) => <Combobox.Item key={option.value} value={option}>{option.label}</Combobox.Item>}</Combobox.Content>
            </Combobox.Root>
        </OverlayProvider>,
    )
}

describe('Select ARIA', () => {
    test('the trigger is a labelled listbox combobox that reports whether the list is open', () => {
        const closed = renderSelect({ value: 'video' })
        const open = renderSelect({ value: 'video', open: true })

        expect(closed).toContain('role="combobox"')
        expect(closed).toContain('aria-haspopup="listbox"')
        expect(closed).toContain('aria-label="Kind"')
        expect(closed).toContain('aria-expanded="false"')
        expect(open).toContain('aria-expanded="true"')
        expect(open).toContain('data-popup-open')
    })

    test('shows the selected option in the trigger and submits its value', () => {
        const markup = renderSelect({ value: 'video' })

        expect(markup).toContain('>Video</span>')
        expect(markup).toContain('name="kind"')
        expect(markup).toContain('value="video"')
    })

    test('shows the placeholder, not a stray value, when nothing is selected', () => {
        const markup = renderSelect({})

        expect(markup).toContain('Choose a kind')
        expect(markup).not.toContain('value="audio"')
    })

    test('passes invalid and disabled state to assistive technology', () => {
        expect(renderSelect({ 'aria-invalid': true })).toContain('aria-invalid="true"')
        expect(renderSelect({ disabled: true })).toMatch(/<button[^>]*disabled=""/)
    })
})

describe('Combobox ARIA', () => {
    test('the input is a labelled list-autocomplete combobox that reports whether the list is open', () => {
        const closed = renderCombobox({})
        const open = renderCombobox({ open: true })

        expect(closed).toContain('role="combobox"')
        expect(closed).toContain('aria-autocomplete="list"')
        expect(closed).toContain('aria-haspopup="listbox"')
        expect(closed).toContain('aria-label="Find a kind"')
        expect(closed).toContain('aria-expanded="false"')
        expect(open).toContain('aria-expanded="true"')
    })

    test('reflects the selected option as the input text and the hidden value', () => {
        const markup = renderCombobox({ defaultValue: options[1] })

        expect(markup).toContain('value="Video"')
        expect(markup).toContain('value="video"')
    })

    test('does not point at an active option until one is highlighted', () => {
        expect(renderCombobox({ open: true })).not.toContain('aria-activedescendant')
    })
})
