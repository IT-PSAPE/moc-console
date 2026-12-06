import { Toggle as BaseToggle } from '@base-ui/react/toggle'
import { ToggleGroup as BaseToggleGroup } from '@base-ui/react/toggle-group'
import { cn } from '@moc/utils/cn'
import type { ComponentProps } from 'react'

// Multi-select group of independent toggle buttons (weekdays, days, tags).
// Use SegmentedControl instead when exactly one option must stay selected.

type ToggleGroupRootProps = Omit<BaseToggleGroup.Props, 'className' | 'defaultValue' | 'multiple' | 'onValueChange' | 'value'> & {
    className?: string
    onValueChange: (value: string[]) => void
    value: readonly string[]
}

function ToggleGroupRoot({ children, className, onValueChange, value, ...props }: ToggleGroupRootProps) {
    function handleValueChange(groupValue: string[]): void {
        onValueChange(groupValue)
    }

    return (
        <BaseToggleGroup multiple value={[...value]} onValueChange={handleValueChange} className={cn('flex flex-wrap gap-1.5', className)} {...props}>
            {children}
        </BaseToggleGroup>
    )
}

type ToggleGroupItemProps = Omit<ComponentProps<typeof BaseToggle>, 'className' | 'value'> & {
    className?: string
    value: string
}

function ToggleGroupItem({ children, className, value, ...props }: ToggleGroupItemProps) {
    return (
        <BaseToggle
            value={value}
            className={cn(
                'inline-flex h-control min-w-control cursor-pointer items-center justify-center rounded-lg border px-2.5 label-sm transition-colors landscape:h-control-lg landscape:min-w-control-lg',
                'touch-manipulation focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-brand motion-reduce:transition-none',
                'border-primary bg-primary text-tertiary shadow-xs hover:bg-secondary hover:text-primary',
                'data-[pressed]:border-brand data-[pressed]:bg-brand data-[pressed]:text-brand',
                'disabled:cursor-not-allowed disabled:opacity-50',
                className,
            )}
            {...props}
        >
            {children}
        </BaseToggle>
    )
}

export const ToggleGroup = Object.assign(ToggleGroupRoot, {
    Item: ToggleGroupItem,
})
