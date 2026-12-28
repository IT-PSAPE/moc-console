import type { ReactNode } from 'react'
import { CaretLeft as NavArrowLeft, CaretRight as NavArrowRight } from '../../icons'
import { Button } from '../controls/button'
import { ButtonGroup } from '../controls/button-group'
import { cn } from '@moc/utils/cn'

type CalendarToolbarProps = {
    className?: string
    period?: ReactNode
    view: string
    onPrevious: () => void
    onNext: () => void
    onToday: () => void
    /** Scope controls on the left. */
    leading?: ReactNode
    /** Controls on the right, after the navigation. */
    children?: ReactNode
}

export function CalendarToolbar({ period, view, onPrevious, onNext, onToday, leading, children, className }: CalendarToolbarProps) {
    return <header className={cn('flex flex-wrap items-center gap-2 border-b border-secondary p-2', className)}>
        {leading && <div className="flex min-w-0 items-center gap-2 landscape:w-full">{leading}</div>}
        <div className={cn('ml-auto flex max-w-full flex-wrap items-center justify-end gap-2', !leading && !children && 'w-full justify-between')}>
            {period && <div className="min-w-0">{period}</div>}
            {period && <ButtonGroup aria-label="Calendar navigation">
                <Button.Icon variant="secondary" aria-label={`Previous ${view}`} icon={<NavArrowLeft />} onClick={onPrevious} />
                <Button variant="secondary" onClick={onToday}>Today</Button>
                <Button.Icon variant="secondary" aria-label={`Next ${view}`} icon={<NavArrowRight />} onClick={onNext} />
            </ButtonGroup>}
            {children}
        </div>
    </header>
}
