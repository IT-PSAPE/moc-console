import { Switch } from "@base-ui/react/switch";
import { cn } from "@moc/utils/cn";
import { cv } from "@moc/utils/cv";
import type { ReactNode } from "react";
import { Label } from "../display/text";

type ToggleProps = {
    checked: boolean
    onChange: (next: boolean) => void
    disabled?: boolean
    size?: 'sm' | 'md'
    className?: string
    children?: ReactNode
    'aria-label'?: string
}

// Off-state edge: an inset ring (no layout shift) in `border-primary`, which
// reaches 3:1 against the white and dark surfaces the track sits on. The
// `after:` pseudo-element widens the pointer target to 24x24 on desktop and
// 44x44 on phones without changing the visual track.
const trackVariants = cv({
    base: [
        'relative inline-flex shrink-0 rounded-full ring-1 ring-inset transition-colors duration-base',
        'after:absolute after:top-1/2 after:left-1/2 after:h-6 after:w-full after:min-w-6 after:-translate-x-1/2 after:-translate-y-1/2 landscape:after:size-11',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-brand',
        // Base UI marks the disabled Switch.Root with `data-disabled` + `aria-disabled`
        // (it stays focusable), not the native `:disabled` pseudo-class.
        'data-[disabled]:cursor-not-allowed data-[disabled]:!bg-quaternary',
    ],
    variants: {
        size: {
            sm: ['h-4 w-7'],
            md: ['h-5 w-9'],
        },
        checked: {
            true: ['bg-brand_solid ring-transparent'],
            false: ['bg-quaternary ring-border-primary'],
        },
    },
    defaultVariants: {
        size: 'md',
        checked: 'false',
    },
})

const thumbVariants = cv({
    base: ['inline-block rounded-full bg-white shadow-xs translate-y-0.5 transition-transform duration-base ease-spring'],
    variants: {
        size: {
            sm: ['size-3'],
            md: ['size-4'],
        },
        checkedAndSize: {
            'sm-on': ['translate-x-3'],
            'sm-off': ['translate-x-0.5'],
            'md-on': ['translate-x-4.5'],
            'md-off': ['translate-x-0.5'],
        },
    },
})

export function Toggle({ checked, onChange, disabled, size = 'md', className, children, ...rest }: ToggleProps) {
    function changeChecked(next: boolean): void { onChange(next) }

    const control = (
        <Switch.Root
            checked={checked}
            onCheckedChange={changeChecked}
            disabled={disabled}
            aria-label={rest['aria-label']}
            className={cn(trackVariants({ size, checked: checked ? 'true' : 'false' }), !children && className)}
        >
            <Switch.Thumb
                className={thumbVariants({
                    size,
                    checkedAndSize: `${size}-${checked ? 'on' : 'off'}` as 'sm-on' | 'sm-off' | 'md-on' | 'md-off',
                })}
            />
        </Switch.Root>
    )

    if (!children) return control

    return (
        <label className={cn('inline-flex min-h-0 landscape:min-h-control-lg items-center gap-2 has-[:disabled]:cursor-not-allowed', className)}>
            {control}
            <Label.sm className="font-medium text-secondary">{children}</Label.sm>
        </label>
    )
}
