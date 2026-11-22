import { cn } from '@moc/utils/cn'

/** The product logo on its brand tile. Size it with `className`; the logo is served at `/logo.svg` by every app. */
export function BrandMark({ className }: { className?: string }) {
    return (
        <span className={cn('inline-flex size-8 shrink-0 overflow-hidden rounded-lg bg-brand_solid', className)}>
            <img src="/logo.svg" alt="" width="32" height="32" className="size-full" />
        </span>
    )
}
