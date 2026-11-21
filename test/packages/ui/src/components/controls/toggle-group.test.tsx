import { describe, expect, test, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { ToggleGroup } from '../../../../../../packages/ui/src/components/controls/toggle-group'

type GroupProps = { onValueChange: (values: string[]) => void }

describe('ToggleGroup', () => {
    test('marks every selected item as pressed so several can be on at once', () => {
        const markup = renderToStaticMarkup(
            <ToggleGroup value={['1', '4']} onValueChange={vi.fn()} aria-label="Repeat on">
                <ToggleGroup.Item value="1" aria-label="Sunday">Su</ToggleGroup.Item>
                <ToggleGroup.Item value="2" aria-label="Monday">Mo</ToggleGroup.Item>
                <ToggleGroup.Item value="4" aria-label="Wednesday">We</ToggleGroup.Item>
            </ToggleGroup>,
        )

        expect(markup.match(/aria-pressed="true"/g)).toHaveLength(2)
        expect(markup.match(/aria-pressed="false"/g)).toHaveLength(1)
        expect(markup).toContain('aria-label="Repeat on"')
    })

    test('forwards the whole selection, including an empty one', () => {
        const onValueChange = vi.fn()
        const group = ToggleGroup({ value: ['1'], onValueChange, children: <ToggleGroup.Item value="1">Su</ToggleGroup.Item> })
        const props = group.props as GroupProps
        props.onValueChange(['1', '2'])
        props.onValueChange([])

        expect(onValueChange).toHaveBeenNthCalledWith(1, ['1', '2'])
        expect(onValueChange).toHaveBeenNthCalledWith(2, [])
    })
})
