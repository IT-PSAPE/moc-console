import type { ComponentProps, ReactElement } from 'react'
import { Tooltip } from './tooltip'

type TooltipLabelProps = Pick<ComponentProps<typeof Tooltip.Content>, 'side'> & {
    children: ReactElement
    label: string
}

// Echoes a control's accessible name as a hover/keyboard-focus tooltip.
export function TooltipLabel({ children, label, side }: TooltipLabelProps) {
    return (
        <Tooltip.Root>
            <Tooltip.Trigger>{children}</Tooltip.Trigger>
            <Tooltip.Content side={side}>{label}</Tooltip.Content>
        </Tooltip.Root>
    )
}
