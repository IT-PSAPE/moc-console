import type { KeyboardEvent } from 'react'

/** Enter commits an autosaving text field the same way leaving it does. */
export function blurOnEnter(event: KeyboardEvent<HTMLInputElement>): void {
  if (event.key === 'Enter') event.currentTarget.blur()
}
