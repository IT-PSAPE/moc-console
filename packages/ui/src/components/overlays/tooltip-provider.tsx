import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip'
import type { ReactNode } from 'react'

const TOOLTIP_DELAY_MS = 400

type TooltipProviderProps = {
    children: ReactNode
    delay?: number
}

export function TooltipProvider({ children, delay = TOOLTIP_DELAY_MS }: TooltipProviderProps) {
    return <BaseTooltip.Provider delay={delay}>{children}</BaseTooltip.Provider>
}
