import { cn } from '@moc/utils/cn'
import { Button } from '../controls/button'

export type SaveStatusValue = 'idle' | 'saving' | 'saved' | 'error'

type SaveStatusProps = { status: SaveStatusValue; onRetry?: () => void; className?: string }

const labels: Record<SaveStatusValue, string> = { idle: '', saving: 'Saving…', saved: 'Saved', error: "Couldn't save" }

/** Compact autosave indicator. Announces politely; shows Retry only for a failed save. */
export function SaveStatus({ status, onRetry, className }: SaveStatusProps) {
    const showRetry = status === 'error' && onRetry !== undefined
    return (
        <span role="status" aria-live="polite" className={cn('inline-flex min-h-control-sm items-center gap-2', className)}>
            {status === 'idle' ? null : <span className={cn('paragraph-xs', status === 'error' ? 'text-error' : 'text-tertiary')}>{labels[status]}</span>}
            {showRetry ? <Button variant="link" onClick={onRetry}>Retry</Button> : null}
        </span>
    )
}
