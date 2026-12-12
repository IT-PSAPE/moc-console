import { Alert } from "@moc/ui/components/feedback/alert"
import { DividedList } from "@moc/ui/components/display/divided-list"
import { ListItemCard } from "@moc/ui/components/display/list-item-card"
import { Label, Paragraph } from "@moc/ui/components/display/text"
import { Button } from "@moc/ui/components/controls/button"
import { Skeleton } from "@moc/ui/components/feedback/skeleton"
import { Calendar, Check, Copy, Radio, X } from "@moc/ui/icons"
import type { YouTubeBroadcastReviewItem } from "./use-youtube-broadcast-review"
import type { RefObject } from "react"

type YouTubeBroadcastReviewProps = {
  isOpen: boolean
  isLoading: boolean
  error: string | null
  channelTitle: string | null
  broadcasts: YouTubeBroadcastReviewItem[]
  studioHref: string
  panelRef: RefObject<HTMLElement | null>
  copiedId: string | null
  onCopyLink: (broadcast: YouTubeBroadcastReviewItem) => void
  onRetry: () => void
  onClose: () => void
}

export function YouTubeBroadcastReview({ isOpen, isLoading, error, channelTitle, broadcasts, studioHref, panelRef, copiedId, onCopyLink, onRetry, onClose }: YouTubeBroadcastReviewProps) {
  function renderBroadcast(broadcast: YouTubeBroadcastReviewItem) {
    function copyLink(): void { onCopyLink(broadcast) }
    return <ListItemCard.Root key={broadcast.id}>
      <ListItemCard.Content>
        <ListItemCard.Title wrap>{broadcast.title}</ListItemCard.Title>
        <ListItemCard.Meta>
          <ListItemCard.MetaItem icon={<Calendar />}>{broadcast.scheduledAt}</ListItemCard.MetaItem>
          <ListItemCard.MetaItem icon={<Radio />}>{broadcast.lifecycle}</ListItemCard.MetaItem>
        </ListItemCard.Meta>
      </ListItemCard.Content>
      <ListItemCard.Trailing>
        <Button aria-label={`Copy link for ${broadcast.title}`} variant="secondary" size="sm" icon={copiedId === broadcast.id ? <Check /> : <Copy />} onClick={copyLink}>Copy link</Button>
        <Button.Link variant="secondary" size="sm" render={<a href={broadcast.studioHref} target="_blank" rel="noopener noreferrer" />}>Open in Studio</Button.Link>
      </ListItemCard.Trailing>
    </ListItemCard.Root>
  }

  function renderBody() {
    if (isLoading) return <div className="mt-3 flex flex-col gap-2" aria-label="Loading broadcasts">
      <Skeleton className="h-5 w-3/4" />
      <Skeleton className="h-4 w-1/2" />
      <Skeleton className="h-5 w-2/3" />
    </div>
    if (error) return <Alert className="mt-3" title="Couldn't review YouTube broadcasts" description={error} variant="error" action={<Button variant="secondary" onClick={onRetry}>Retry review</Button>} />
    if (broadcasts.length === 0) return <Paragraph.sm className="mt-3 text-tertiary">No active or upcoming broadcasts were returned. This review cannot confirm whether an earlier broadcast was completed or removed.</Paragraph.sm>
    return <DividedList className="mt-3">{broadcasts.map(renderBroadcast)}</DividedList>
  }

  if (!isOpen) return null
  return <section ref={panelRef} tabIndex={-1} aria-label="YouTube broadcast review" aria-busy={isLoading} className="mt-3 border-t border-secondary pt-3">
    <header className="flex items-start gap-3">
      <div className="min-w-0 flex-1">
        <Label.sm>{channelTitle ? `Reviewing ${channelTitle}` : "Review YouTube broadcasts"}</Label.sm>
        <Paragraph.xs className="text-tertiary">If the title and time match, copy the existing link and check setup in Studio.</Paragraph.xs>
      </div>
      <Button.Icon aria-label="Close YouTube review" variant="ghost" icon={<X />} onClick={onClose} />
    </header>
    {renderBody()}
    <Button.Link className="mt-3" variant="secondary" size="sm" render={<a href={studioHref} target="_blank" rel="noopener noreferrer" />}>Open YouTube Studio</Button.Link>
  </section>
}
