import type { ComponentProps } from 'react'
import { cn } from '@moc/utils/cn'
import { Funnel } from '../../icons'
import { Indicator } from '../display/indicator'
import { Button } from './button'

type FilterButtonProps = ComponentProps<typeof Button> & { hasActiveFilters: boolean }

export function FilterButton({ children = 'Filter', className, hasActiveFilters, 'aria-label': label = 'Filter', ...props }: FilterButtonProps) {
    return (
        <Button variant="secondary" icon={<Funnel />} aria-label={hasActiveFilters ? `${label}, filters applied` : label} className={cn(
            'relative portrait:size-control-lg portrait:gap-0 portrait:px-0 portrait:[&>span:last-child]:absolute portrait:[&>span:last-child]:top-1 portrait:[&>span:last-child]:right-1',
            className,
        )} {...props}>
            <span className="portrait:sr-only">{children}</span>
            <Indicator.Dot color="brand" aria-hidden="true" className={hasActiveFilters ? undefined : 'opacity-0'} />
        </Button>
    )
}
