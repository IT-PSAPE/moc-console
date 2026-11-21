import { cn } from '@moc/utils/cn'
import { cv } from '@moc/utils/cv'
import { Button } from '../controls/button'
import { Label, Paragraph } from '../display/text'
import { WarningCircle, CheckCircle, Info as InfoCircle, Lightbulb as LightBulb, Warning as WarningTriangle, X as Xmark } from '@phosphor-icons/react'
import type { HTMLAttributes, ReactNode } from 'react'

// ─── Types ──────────────────────────────────────────────────────────

export type FeedbackVariant = 'error' | 'warning' | 'success' | 'info' | 'feature'
export type FeedbackStyle = 'filled' | 'outline'

// ─── Variant Icons ──────────────────────────────────────────────────

const variantIcons: Record<FeedbackVariant, ReactNode> = {
    error: <WarningCircle className="size-4" />,
    warning: <WarningTriangle className="size-4" />,
    success: <CheckCircle className="size-4" />,
    info: <InfoCircle className="size-4" />,
    feature: <LightBulb className="size-4" />,
}

// ─── Variants ───────────────────────────────────────────────────────

const alertVariants = cv({
    base: ['flex flex-wrap items-start gap-3 rounded-lg p-3'],
    variants: {
        variant: {
            error: [''],
            warning: [''],
            success: [''],
            info: [''],
            feature: [''],
        },
        style: {
            filled: ['border border-transparent'],
            outline: ['bg-primary border'],
        },
    },
    defaultVariants: {
        variant: 'info',
        style: 'filled',
    },
})

const colorMap: Record<FeedbackVariant, Record<FeedbackStyle, string>> = {
    error: {
        filled: 'bg-error text-error',
        outline: 'border-error/20 text-error',
    },
    warning: {
        filled: 'bg-utility-yellow-50 text-utility-yellow-700',
        outline: 'border-utility-yellow-700/20 text-utility-yellow-700',
    },
    success: {
        filled: 'bg-success text-success',
        outline: 'border-text-success/20 text-success',
    },
    info: {
        filled: 'bg-utility-blue-50 text-utility-blue-700',
        outline: 'border-utility-blue-700/20 text-utility-blue-700',
    },
    feature: {
        filled: 'bg-utility-purple-50 text-utility-purple-700',
        outline: 'border-utility-purple-700/20 text-utility-purple-700',
    },
}

// ─── Component ──────────────────────────────────────────────────────

type AlertProps = Omit<HTMLAttributes<HTMLDivElement>, 'style'> & {
    title: string
    description?: string
    action?: ReactNode
    variant?: FeedbackVariant
    style?: FeedbackStyle
    dismissible?: boolean
    onDismiss?: () => void
    icon?: ReactNode
}

export function Alert({ title, description, action, variant = 'info', style = 'filled', dismissible = false, onDismiss, icon, className, ...props}: AlertProps) {
    return (
        <div
            role={variant === 'error' ? 'alert' : 'status'}
            aria-live={variant === 'error' ? 'assertive' : 'polite'}
            className={cn(alertVariants({ variant, style }), colorMap[variant][style], className)}
            {...props}
        >
            <span className="shrink-0 mt-0.5">{icon ?? variantIcons[variant]}</span>
            <div className="min-w-40 max-w-full flex-1 break-words [overflow-wrap:anywhere]">
                <Label.sm className="text-inherit">{title}</Label.sm>
                {description && (
                    <Paragraph.sm className="text-inherit/80 mt-0.5">{description}</Paragraph.sm>
                )}
            </div>
            {action && <span className="max-w-full shrink-0">{action}</span>}
            {dismissible && onDismiss && (
                <Button.Icon
                    aria-label="Dismiss"
                    icon={<Xmark weight="regular" />}
                    variant="ghost"
                    size="sm"
                    onClick={onDismiss}
                />
            )}
        </div>
    )
}
