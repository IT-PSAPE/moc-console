// An explicit `aria-label` names the control; otherwise a surrounding FormField
// label does. Base UI's field wiring would let its label override `aria-label`.
export function labelOverride(props: { 'aria-label'?: string, 'aria-labelledby'?: string }): { 'aria-labelledby'?: string } {
    return props['aria-label'] ? { 'aria-labelledby': props['aria-labelledby'] } : {}
}
