import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip'
import type { ReactNode } from 'react'

type TooltipRootProps = {
    children: ReactNode
    disabled?: boolean
}

export function TooltipRoot({ children, disabled }: TooltipRootProps) {
    return <BaseTooltip.Root disabled={disabled}>{children}</BaseTooltip.Root>
}
