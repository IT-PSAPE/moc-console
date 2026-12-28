import { cn } from '@moc/utils/cn'
import type { HTMLAttributes } from 'react'
import { drawerMotionClassName } from './overlay-motion'

export const mobileSheetPositionerClassName = cn(
    'pointer-events-none !fixed !inset-0 !z-[9050] !flex !h-auto !w-auto !transform-none items-end justify-center outline-none',
)

// One resting height. Naming it makes Base UI judge a release by the finger's
// speed as it lifts, so a short flick closes the sheet; without it only a long
// or uniformly fast drag does.
export const mobileSheetSnapPoints = [1]

// Row text lines up with the 1.25rem margin every sheet uses: 0.625rem here plus the row's own.
export const mobileSheetListContentClassName = 'gap-0 overflow-hidden p-0 landscape:pb-[env(safe-area-inset-bottom)]'
export const mobileSheetListClassName = 'min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-2.5 pb-2'

// A sheet is as tall as its content. These have content that changes while it
// is open (search results, a record still loading), so they hold one height.
export const mobileSheetSearchPanelClassName = 'h-[min(75dvh,calc(100dvh-var(--drawer-keyboard-inset,0px)-1rem))]'
export const mobileSheetRecordPanelClassName = 'h-[min(90dvh,calc(100dvh-var(--drawer-keyboard-inset,0px)-1rem))]'

// Base UI supplies the live swipe and nested-drawer values used here. Keeping
// the complete transform on the popup lets its gesture engine drive it while
// recessing parent sheets natively.
export const mobileDrawerStackPopupClassName = cn(
    'group/sheet [--sheet-peek:0.75rem] [--sheet-stack-step:0.04]',
    '[--sheet-stack-progress:clamp(0,var(--drawer-swipe-progress),1)]',
    '[--sheet-stack-peek-offset:max(0px,calc((var(--nested-drawers)-var(--sheet-stack-progress))*var(--sheet-peek)))]',
    '[--sheet-stack-scale-base:max(0,calc(1-(var(--nested-drawers)*var(--sheet-stack-step))))]',
    '[--sheet-stack-scale:calc(var(--sheet-stack-scale-base)+(var(--sheet-stack-step)*var(--sheet-stack-progress)))]',
    '[--sheet-stack-shrink:calc(1-var(--sheet-stack-scale))]',
    '[--sheet-stack-height:max(0px,var(--drawer-frontmost-height,var(--drawer-height)))]',
    '[--sheet-translate-y:calc(var(--drawer-swipe-movement-y)-var(--sheet-stack-peek-offset)-(var(--sheet-stack-shrink)*var(--sheet-stack-height)))]',
    '[transform:translateY(var(--sheet-translate-y))_scale(var(--sheet-stack-scale))]',
    'origin-[50%_100%] will-change-transform',
    'transition-[transform,height] duration-sheet data-[nested-drawer-swiping]:duration-0',
    drawerMotionClassName,
    // The sheet stays opaque while it travels: it is one solid object, not a fade.
    'data-[starting-style]:[transform:translateY(100%)] data-[ending-style]:[transform:translateY(100%)]',
    'data-[nested-drawer-open]:h-[var(--sheet-stack-height)] data-[nested-drawer-open]:overflow-hidden',
)

export const mobileDrawerStackContentClassName = cn(
    'flex min-h-0 flex-1 flex-col transition-opacity duration-base',
    'group-data-[nested-drawer-open]/sheet:opacity-0 group-data-[nested-drawer-swiping]/sheet:opacity-100',
)

export function MobileSheetHandle({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
    return (
        <div className={cn('flex h-6 shrink-0 touch-none select-none items-center justify-center active:cursor-grabbing', className)} aria-hidden="true" {...props}>
            <div className="h-1.5 w-10 rounded-full bg-quaternary/70" />
        </div>
    )
}
