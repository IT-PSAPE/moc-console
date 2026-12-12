import { Alert } from '@moc/ui/components/feedback/alert'
import { Button } from '@moc/ui/components/controls/button'
import type { ReactNode } from 'react'

type ProviderCreateRecoveryProps = {
  error: { title: string; description: string } | null
  resetError: { title: string; description: string } | null
  reviewHref?: string
  reviewAction?: ReactNode
  canReset: boolean
  isReviewing: boolean
  onReset: () => void
}

export function ProviderCreateRecovery({ error, resetError, reviewHref, reviewAction, canReset, isReviewing, onReset }: ProviderCreateRecoveryProps) {
  const current = resetError ?? error
  if (!current) return null
  return <Alert title={current.title} description={current.description} variant="error" action={canReset ? <span className="flex max-w-full flex-wrap gap-2 portrait:flex-col">
    {reviewAction ?? (reviewHref ? <Button.Link variant="secondary" render={<a href={reviewHref} target="_blank" rel="noopener noreferrer" />}>Review streams</Button.Link> : null)}
    <Button className="h-auto min-h-control max-w-full whitespace-normal" variant="secondary" disabled={isReviewing} onClick={onReset}>{isReviewing ? 'Starting…' : 'Start new request after review'}</Button>
  </span> : undefined} />
}
