import { Button } from "@moc/ui/components/controls/button"
import { Alert } from "@moc/ui/components/feedback/alert"
import type { RequestLinkNotice } from "./use-request-link-change"

type RequestLinkFeedbackProps = {
  loadError: Error | null
  notice: RequestLinkNotice | null
  isFetching: boolean
  onRetry: () => void
}

export function RequestLinkFeedback({ loadError, notice, isFetching, onRetry }: RequestLinkFeedbackProps) {
  if (loadError) return (
    <Alert title="Could not load request links" description="Refresh to review the current links." variant="error" action={
      <Button variant="secondary" size="sm" onClick={onRetry} disabled={isFetching} aria-busy={isFetching || undefined}>
        {isFetching ? "Refreshing…" : "Refresh links"}
      </Button>
    } />
  )
  return notice ? <Alert {...notice} /> : null
}
