import type { ReactNode } from 'react'
import { CaretLeft as NavArrowLeft, CaretRight as NavArrowRight } from '../../icons'
import { Button } from '../controls/button'
import { ButtonGroup } from '../controls/button-group'
import { Select } from '../form/select'
import { cn } from '@moc/utils/cn'

type CalendarToolbarProps = {
    className?: string
    period?: ReactNode
    view: string
    views?: { value: string; label: string }[]
    onViewChange?: (value: string) => void
    onPrevious: () => void
    onNext: () => void
    onToday: () => void
    /** Scope controls on the left. */
    leading?: ReactNode
    /** Controls next to the scope, such as a filter. */
    children?: ReactNode
}

export function CalendarToolbar({ period, view, views, onViewChange, onPrevious, onNext, onToday, leading, children, className }: CalendarToolbarProps) {
    function renderView(option: NonNullable<CalendarToolbarProps['views']>[number]) {
        return <Select.Item key={option.value} value={option.value}>{option.label}</Select.Item>
    }
    function changeView(value: string | null) {
        if (value !== null) onViewChange?.(value)
    }
    return <header className={cn('flex flex-wrap items-center gap-2 border-b border-secondary p-2', className)}>
        {(leading || children) && <div className="flex min-w-0 items-center gap-2 landscape:w-full">{leading}{children}</div>}
        <div className={cn('ml-auto flex max-w-full flex-wrap items-center justify-end gap-2', !leading && !children && !views && 'w-full justify-between')}>
            {period && <div className={cn('min-w-0', views && 'portrait:order-last portrait:w-full portrait:text-right')}>{period}</div>}
            {views && onViewChange && <Select.Root value={view} onValueChange={changeView} items={views}><Select.Trigger className="!w-auto !bg-primary" aria-label="Calendar view" /><Select.Content>{views.map(renderView)}</Select.Content></Select.Root>}
            {period && <ButtonGroup aria-label="Calendar navigation" className="h-control landscape:h-[calc(var(--spacing-control-lg)+2px)] [&>button]:h-full!">
                <Button.Icon variant="secondary" className="focus-visible:-outline-offset-2" aria-label={`Previous ${view}`} icon={<NavArrowLeft />} onClick={onPrevious} />
                <Button variant="secondary" className="focus-visible:-outline-offset-2" onClick={onToday}>Today</Button>
                <Button.Icon variant="secondary" className="focus-visible:-outline-offset-2" aria-label={`Next ${view}`} icon={<NavArrowRight />} onClick={onNext} />
            </ButtonGroup>}
        </div>
    </header>
}
