import { Card } from '@moc/ui/components/display/card'
import { Paragraph } from '@moc/ui/components/display/text'
import { RetryNotification } from '@moc/ui/components/feedback/retry-notification'
import { Skeleton } from '@moc/ui/components/feedback/skeleton'
import landscape from './daily-quote-landscape.webp'
import { useOverviewContext } from './overview-context'

export function OverviewBanner() {
  const { state, actions } = useOverviewContext()
  return (
    <Card role="region" aria-label="Daily quote" aria-busy={state.quoteLoading || undefined} className="relative isolate min-h-[12.5rem] flex-row items-center border-0 bg-quote-art p-4 shadow-none motion-safe:animate-fade-in tablet:p-3 landscape:min-h-[9.5rem] landscape:items-end landscape:pt-16 portrait:p-2 portrait:pt-14">
      <img src={landscape} alt="" className="pointer-events-none absolute inset-0 -z-20 size-full object-cover object-[76%_center] dark:opacity-60 landscape:object-[84%_center]" />
      {state.quoteImageUrl ? <img key={state.quoteImageUrl} src={state.quoteImageUrl} alt="" onError={actions.hideQuoteImage} className="pointer-events-none absolute inset-0 -z-10 size-full object-cover dark:opacity-70" /> : null}
      <Card.Content className="w-[54%] min-w-0 max-w-[42rem] rounded-lg border-0 bg-primary px-6 py-5 tablet:w-[60%] tablet:px-5 landscape:w-full landscape:max-w-none portrait:px-4 portrait:py-4">
        {state.quoteLoading ? <div role="status" aria-label="Loading daily quote" className="flex flex-col gap-3 py-1">
          <Skeleton className="h-5 w-full" />
          <Skeleton className="h-5 w-11/12" />
          <Skeleton className="h-5 w-5/6" />
          <Skeleton className="mt-2 h-3 w-32" />
        </div> : state.quoteError ? (
          <RetryNotification title="Couldn't load daily quote" description={state.quoteError.message} onRetry={actions.retryQuote} isRetrying={state.quoteRetrying} />
        ) : state.quoteText ? (
          <figure>
            <blockquote className="whitespace-pre-wrap font-[Georgia,serif] text-[1.1875rem]/[1.45] text-primary [overflow-wrap:anywhere] landscape:text-[1.0625rem]/[1.5]">{state.quoteText}</blockquote>
            {state.attribution ? <figcaption className="label-sm mt-3 border-l-2 border-quote-accent pl-3 text-secondary [overflow-wrap:anywhere]">{state.attribution}</figcaption> : null}
          </figure>
        ) : <Paragraph.md className="text-secondary">Your day, at a glance.</Paragraph.md>}
      </Card.Content>
    </Card>
  )
}
