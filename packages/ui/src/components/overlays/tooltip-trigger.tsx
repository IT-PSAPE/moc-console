import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip'
import type { ReactElement } from 'react'

type TooltipTriggerProps = {
    children: ReactElement
}

// The tooltip never replaces the control's own accessible name: it is a
// visual echo of it, so the trigger keeps its own `aria-label`/text.
export function TooltipTrigger({ children }: TooltipTriggerProps) {
    return <BaseTooltip.Trigger render={children} />
}
