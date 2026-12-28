import { Toggle as BaseToggle } from '@base-ui/react/toggle'
import { ToggleGroup } from '@base-ui/react/toggle-group'
import { cn } from '@moc/utils/cn'
import type { ComponentProps, ReactNode } from 'react'
import { SelectionMarker } from './selection-marker'

// ─── Root ────────────────────────────────────────────────
//
// Backed by Base UI's ToggleGroup in single-select mode (`multiple={false}`).
// ToggleGroup models its value as an array, so we bridge to/from the single
// string value the public API exposes. Deselecting the active item (which
// Base UI would allow) is suppressed to preserve segmented-control semantics
// where exactly one item stays selected.

type SegmentedControlRootProps = Omit<ToggleGroup.Props, 'className' | 'defaultValue' | 'multiple' | 'onValueChange' | 'value'> & {
    className?: string
    defaultValue?: string
    fill?: boolean
    onValueChange?: (value: string) => void
    value?: string
}

function SegmentedControlRoot({ children, className, defaultValue = '', fill = false, onValueChange, value, ...props }: SegmentedControlRootProps) {
    const isControlled = value !== undefined
    function handleValueChange(groupValue: string[], eventDetails: ToggleGroup.ChangeEventDetails): void {
        const next = groupValue[0]
        if (next === undefined) {
            eventDetails.cancel()
            return
        }
        onValueChange?.(next)
    }

    return (
        <ToggleGroup
            multiple={false}
            value={isControlled ? (value ? [value] : []) : undefined}
            defaultValue={isControlled ? undefined : (defaultValue ? [defaultValue] : [])}
            onValueChange={handleValueChange}
            className={cn(
                'isolate inline-flex h-control max-w-full min-w-0 items-center gap-0.5 overflow-x-auto overscroll-x-contain rounded-lg bg-secondary p-0.5 scrollbar-hidden landscape:h-control-lg',
                fill && 'flex w-full',
                className,
            )}
            {...props}
        >
            <SelectionMarker.Group>{children}</SelectionMarker.Group>
        </ToggleGroup>
    )
}

// ─── Item ────────────────────────────────────────────────

type SegmentedControlItemProps = Omit<ComponentProps<typeof BaseToggle>, 'className' | 'value'> & {
    className?: string
    icon?: ReactNode
    value: string
    hide?: boolean
}

function SegmentedControlItem({ children, className, icon, value, hide, ...props }: SegmentedControlItemProps) {
    if (hide) return null

    function renderItem(itemProps: ComponentProps<'button'>, state: { pressed: boolean }) {
        return (
            <button {...itemProps}>
                {state.pressed ? <SelectionMarker.Indicator className="-inset-px rounded-md border-2 border-primary bg-primary shadow-xs" /> : null}
                {icon && <span className="flex size-4 shrink-0 items-center justify-center">{icon}</span>}
                {children}
            </button>
        )
    }

    return (
        <BaseToggle
            value={value}
            className={cn(
                'relative inline-flex h-full min-w-max flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-transparent px-3 label-sm transition-colors',
                'touch-manipulation focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-border-brand data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 disabled:cursor-not-allowed disabled:opacity-50',
                'text-tertiary hover:text-primary',
                'data-[pressed]:text-primary',
                className,
            )}
            render={renderItem}
            {...props}
        />
    )
}

// ─── Compound Export ─────────────────────────────────────

export const SegmentedControl = Object.assign(SegmentedControlRoot, {
    Item: SegmentedControlItem,
})
