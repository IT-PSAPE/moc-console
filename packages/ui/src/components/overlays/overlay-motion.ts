import { cn } from '@moc/utils/cn'

// One motion recipe per kind of overlay (docs/design-system.md §11), so every
// surface of a kind opens and closes alike and leaves faster than it arrives.
//
// Tailwind writes `scale-*` and `translate-*` to the CSS `scale` and
// `translate` properties. They have to be named in the transition list:
// `transition-[transform]` does not cover them and the panel jumps.

const exitClassName = 'data-[ending-style]:duration-fast data-[ending-style]:ease-exit'
const fadeClassName = 'data-[starting-style]:opacity-0 data-[ending-style]:opacity-0'

// While a finger moves a drawer nothing may lag behind it. The `not-` part is
// what lets a swipe slide the drawer away: Base UI marks it as closing while it
// is still marked as swiping, and a zero duration at that moment makes it vanish.
const drawerFollowClassName = 'data-[swiping]:not-data-[ending-style]:duration-0'
const drawerExitClassName = 'data-[ending-style]:duration-slow'

/** Menus, selects, popovers: grow out of the control that opened them. */
export const popupMotionClassName = cn(
    'origin-[var(--transform-origin)] transition-[opacity,scale] duration-base ease-enter',
    'data-[starting-style]:scale-95 data-[ending-style]:scale-98',
    fadeClassName,
    exitClassName,
)

/** Centred dialogs: settle up into place. */
export const dialogMotionClassName = cn(
    'origin-center transition-[opacity,scale,translate] duration-base ease-enter',
    'data-[starting-style]:translate-y-2 data-[starting-style]:scale-96 data-[ending-style]:scale-98',
    fadeClassName,
    exitClassName,
)

/** The command menu hangs from the top of the screen, so it drops into place. */
export const topDialogMotionClassName = cn(dialogMotionClassName, 'origin-top data-[starting-style]:-translate-y-2')

export const tooltipMotionClassName = cn('transition-opacity duration-fast data-[instant]:duration-0', fadeClassName)

const backdropClassName = 'pointer-events-auto fixed inset-0 bg-overlay/50'

/** Backdrop behind a dialog or a side drawer. */
export const backdropMotionClassName = cn(backdropClassName, 'backdrop-blur-[2px] transition-opacity duration-base ease-enter', fadeClassName, exitClassName)

/**
 * Backdrop behind a bottom sheet. It shares the sheet's curve and time, clears
 * as a finger pulls the sheet away, and skips the blur, which phones repaint
 * every frame.
 */
export const sheetBackdropMotionClassName = cn(
    backdropClassName,
    'opacity-[calc(1-var(--drawer-swipe-progress,0))] transition-opacity duration-sheet ease-sheet',
    drawerFollowClassName,
    fadeClassName,
    drawerExitClassName,
)

/** Shared by side drawers and bottom sheets; each supplies its own transform. */
export const drawerMotionClassName = cn('ease-sheet', drawerFollowClassName, drawerExitClassName)
