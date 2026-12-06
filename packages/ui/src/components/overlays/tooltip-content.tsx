import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip'
import { cn } from '@moc/utils/cn'
import type { ReactNode } from 'react'

type TooltipSide = 'top' | 'bottom' | 'left' | 'right'

type TooltipContentProps = {
    children: ReactNode
    className?: string
    side?: TooltipSide
    sideOffset?: number
}

// Inverse neutral surface (`bg-primary` text on `text-primary` fill) so the tip
// reads against both light and dark pages. Hidden on touch-only devices, where
// there is no hover and a long-press would otherwise leave a stuck tip.
const tooltipPopupClassName = [
    'pointer-events-none max-w-64 rounded-md bg-text-primary px-2 py-1 text-balance paragraph-xs text-background-primary shadow-lg',
    'transition-opacity duration-150 motion-reduce:transition-none data-[starting-style]:opacity-0 data-[ending-style]:opacity-0',
    '[@media(hover:none)]:hidden',
].join(' ')

export function TooltipContent({ children, className, side = 'top', sideOffset = 6 }: TooltipContentProps) {
    return (
        <BaseTooltip.Portal>
            <BaseTooltip.Positioner side={side} sideOffset={sideOffset} className="z-[9100]">
                <BaseTooltip.Popup className={cn(tooltipPopupClassName, className)}>{children}</BaseTooltip.Popup>
            </BaseTooltip.Positioner>
        </BaseTooltip.Portal>
    )
}
