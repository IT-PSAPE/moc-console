import type { ReactNode } from 'react'
import { CaretLeft as NavArrowLeft, CaretRight as NavArrowRight } from '../../icons'
import { getCalendarToolbarLabels } from '@moc/utils/calendar-presentation'
import { Button } from '../controls/button'
import { ButtonGroup } from '../controls/button-group'
import { Select } from '../form/select'
import { cn } from '@moc/utils/cn'

type CalendarToolbarProps = {
    className?: string
    date: Date
    view: string
    views?: { value: string; label: string }[]
    onViewChange?: (value: string) => void
    onPrevious: () => void
    onNext: () => void
    onToday: () => void
    /** Controls placed before the date navigation, such as a scope switcher. */
    leading?: ReactNode
    /** Controls placed after the view select, such as a filter. */
    children?: ReactNode
}

/** One toolbar row: leading controls, date navigation and title, then view select and trailing controls. It wraps on narrow widths. */
export function CalendarToolbar({ date, view, views, onViewChange, onPrevious, onNext, onToday, leading, children, className }: CalendarToolbarProps) {
    const labels = getCalendarToolbarLabels(date, view)
    function renderView(option: NonNullable<CalendarToolbarProps['views']>[number]) {
        return <Select.Item key={option.value} value={option.value}>{option.label}</Select.Item>
    }
    function changeView(value: string | null) {
        if (value !== null) onViewChange?.(value)
    }
    return <header className={cn('flex flex-wrap items-center gap-2 border-b border-secondary p-2', className)}>
        {leading}
        {view !== 'agenda' && <ButtonGroup aria-label="Calendar navigation">
            <Button.Icon variant="secondary" aria-label={`Previous ${view}`} icon={<NavArrowLeft />} onClick={onPrevious} />
            <Button variant="secondary" onClick={onToday}>Today</Button>
            <Button.Icon variant="secondary" aria-label={`Next ${view}`} icon={<NavArrowRight />} onClick={onNext} />
        </ButtonGroup>}
        {view !== 'agenda' && <div className="flex min-w-0 flex-1 basis-32 items-baseline gap-2" aria-live="polite" aria-atomic="true">
            <h2 className="min-w-0 truncate label-md text-primary">{labels.title}</h2>
            {labels.range && <p className="shrink-0 paragraph-sm text-tertiary portrait:hidden">{labels.range}</p>}
        </div>}
        <div className="ml-auto flex items-center gap-2">
            {views && onViewChange && <Select.Root value={view} onValueChange={changeView} items={views}><Select.Trigger className="!w-auto !bg-primary" aria-label="Calendar view" /><Select.Content>{views.map(renderView)}</Select.Content></Select.Root>}
            {children}
        </div>
    </header>
}
