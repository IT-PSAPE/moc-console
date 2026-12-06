import { StrictMode, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { IconContext } from '@phosphor-icons/react'
import { Button } from '@moc/ui/components/controls/button'
import { Label, Paragraph } from '@moc/ui/components/display/text'
import { FeedbackProvider, useFeedback } from '@moc/ui/components/feedback/feedback-provider'
import { Notification } from '@moc/ui/components/feedback/notification'
import { RetryNotification } from '@moc/ui/components/feedback/retry-notification'
import { ConfirmationDialog } from '@moc/ui/components/overlays/confirmation-dialog'
import { OverlayProvider } from '@moc/ui/components/overlays/overlay-provider'
import '@moc/ui/styles.css'

function FeedbackFixture() {
    const { dismissToast, toast, notify } = useFeedback()
    const [source, setSource] = useState(true)
    const [retrying, setRetrying] = useState(false)
    const [retryCount, setRetryCount] = useState(0)
    const [longRetryCount, setLongRetryCount] = useState(0)
    const [renderCount, setRenderCount] = useState(0)
    const [dialog, setDialog] = useState(false)
    const [dialogError, setDialogError] = useState('')
    const [description, setDescription] = useState('Retry this source without losing other notices.')
    const [feedbackScope, setFeedbackScope] = useState('workspace-a')
    const [dedupeId, setDedupeId] = useState('')
    const [dedupeIds, setDedupeIds] = useState<string[]>([])
    const [dedupeRetryCount, setDedupeRetryCount] = useState(0)
    const dedupeRetryResolver = useRef<(() => void) | null>(null)
    const dedupeRetryAttempts = useRef(0)
    const errorBatch = useRef(0)

    function rerender(): void { setRenderCount(current => current + 1) }
    function toggleSource(): void { setSource(current => !current) }
    function retry(): void { setRetryCount(current => current + 1); setRetrying(true) }
    function finishRetry(): void { setRetrying(false) }
    function showSuccess(): void { toast({ title: 'Saved successfully', variant: 'success', duration: 3000 }) }
    function showError(): void { toast({ title: 'Action failed', variant: 'error' }) }
    function showNonDismissibleError(): void { notify({ title: 'Pinned error', description: 'This notice stays available while its source is active.', variant: 'error', dismissible: false }) }
    function showMany(): void {
        const batch = errorBatch.current
        errorBatch.current += 1
        for (let index = 1; index <= 6; index += 1) {
            toast({ title: `Independent error ${batch * 6 + index}`, description: 'Each error can be dismissed separately.', variant: 'error' })
        }
    }
    function retryLong(): void { setLongRetryCount(current => current + 1) }
    function showLong(): void { notify({ title: 'Long error', description: 'https://example.com/'.repeat(30), variant: 'error', retry: retryLong }) }
    function runDedupedRetry(): Promise<void> {
        dedupeRetryAttempts.current += 1
        setDedupeRetryCount(dedupeRetryAttempts.current)
        return new Promise<void>(function waitForRetry(resolve): void {
            dedupeRetryResolver.current = resolve
        })
    }
    function addDedupedFailure(title: string): void {
        const id = toast({ title: `${feedbackScope} ${title}`, description: 'This error is scoped and retryable.', variant: 'error', dedupeKey: `resource:${feedbackScope}`, retry: runDedupedRetry })
        setDedupeId(id)
        setDedupeIds([...dedupeIds, id])
    }
    function showDedupedFailure(): void { addDedupedFailure('refresh failed') }
    function updateDedupedFailure(): void { addDedupedFailure('refresh still failed') }
    function switchFeedbackScope(): void { setFeedbackScope(feedbackScope === 'workspace-a' ? 'workspace-b' : 'workspace-a') }
    function dismissDedupedFailure(): void { if (dedupeId) dismissToast(dedupeId) }
    function finishDedupedRetry(): void {
        const resolve = dedupeRetryResolver.current
        dedupeRetryResolver.current = null
        resolve?.()
    }
    function openDialog(): void { setDialog(true) }
    function confirm(): void { setDialogError('Please retry the operation.') }
    function changeDescription(): void { setDescription('The source reported a different message.') }
    function enterFullscreen(): void { void document.getElementById('feedback-surface')?.requestFullscreen() }

    return (
        <main id="feedback-surface" className="flex min-h-svh flex-col items-start gap-3 bg-primary p-6 text-primary">
            <Label.lg>Notification verification</Label.lg>
            <Paragraph.sm>Render {renderCount} · Retries {retryCount}</Paragraph.sm>
            <Paragraph.sm data-testid="long-retry-count">Long retries: {longRetryCount}</Paragraph.sm>
            <Paragraph.sm data-testid="dedupe-ids">Feedback IDs: {dedupeIds.join(',')}</Paragraph.sm>
            <Paragraph.sm data-testid="dedupe-retry-count">Deduped retries: {dedupeRetryCount}</Paragraph.sm>
            <div className="grid w-full max-w-sm grid-cols-2 gap-2">
            <Button onClick={rerender}>Rerender source</Button>
            <Button onClick={toggleSource}>Toggle source</Button>
            <Button onClick={finishRetry}>Finish retry</Button>
            <Button onClick={changeDescription}>Change notification message</Button>
            <Button onClick={showMany}>Show six errors</Button>
            <Button onClick={showSuccess}>Show success</Button>
            <Button onClick={showError}>Show action error</Button>
            <Button onClick={showLong}>Show long error</Button>
            <Button onClick={showDedupedFailure}>Show deduped error</Button>
            <Button onClick={updateDedupedFailure}>Update deduped error</Button>
            <Button onClick={switchFeedbackScope}>Switch feedback scope</Button>
            <Button onClick={dismissDedupedFailure}>Dismiss deduped error</Button>
            <Button onClick={finishDedupedRetry}>Finish deduped retry</Button>
            <Button onClick={openDialog}>Open dialog</Button>
            <Button onClick={enterFullscreen}>Enter fullscreen</Button>
            <Button onClick={showNonDismissibleError}>Show non-dismissible error</Button>
            </div>
            {source ? <RetryNotification title="Initial load failed" description={description} onRetry={retry} isRetrying={retrying} /> : null}
            <ConfirmationDialog open={dialog} onOpenChange={setDialog} title="Confirm operation" description="Verify toast interaction while this dialog is open." confirmLabel="Confirm" onConfirm={confirm} errorText={dialogError} />
            <Notification title="Persistent information" description="This message is intentionally persistent." duration={0} />
        </main>
    )
}

createRoot(document.getElementById('root')!).render(
    <StrictMode><IconContext.Provider value={{ size: 24, weight: "duotone", "aria-hidden": true }}><OverlayProvider><FeedbackProvider><FeedbackFixture /></FeedbackProvider></OverlayProvider></IconContext.Provider></StrictMode>,
)
