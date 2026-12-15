import { Badge } from "@moc/ui/components/display/badge"
import { Button } from "@moc/ui/components/controls/button"
import { ListItemCard } from "@moc/ui/components/display/list-item-card"
import { formatDateTime } from "@moc/utils/date-format"
import { Calendar, User } from "@moc/ui/icons"
import type { PendingCreationItem } from "./pending-creation-item"
import { StreamProviderIcon } from "./stream-provider-icon"

type PendingCreationRowProps = {
  item: PendingCreationItem
  isRetrying: boolean
  isBusy: boolean
  onRetry: (item: PendingCreationItem) => void
  onDismiss: (item: PendingCreationItem) => void
}

const providerName = { youtube: "YouTube", zoom: "Zoom" } as const

export function PendingCreationRow({ item, isRetrying, isBusy, onRetry, onDismiss }: PendingCreationRowProps) {
  function handleRetry() {
    onRetry(item)
  }

  function handleDismiss() {
    onDismiss(item)
  }

  return (
    <ListItemCard.Root>
      <ListItemCard.Content>
        <ListItemCard.TitleRow>
          <ListItemCard.Title>{item.title}</ListItemCard.Title>
          {item.message ? <ListItemCard.Issue label={item.message} /> : null}
        </ListItemCard.TitleRow>
        <ListItemCard.Meta>
          <ListItemCard.MetaItem icon={<StreamProviderIcon provider={item.provider} decorative />}>{providerName[item.provider]}</ListItemCard.MetaItem>
          <ListItemCard.MetaItem icon={<Calendar />}>{formatDateTime(item.startsAt, { fallback: "No schedule" })}</ListItemCard.MetaItem>
          {item.startedBy ? <ListItemCard.MetaItem icon={<User />}>{item.startedBy}</ListItemCard.MetaItem> : null}
        </ListItemCard.Meta>
      </ListItemCard.Content>
      <ListItemCard.Trailing>
        {item.isInProgress ? <Badge color="yellow" label="Creating…" /> : <Badge color="red" label="Not created" />}
        <Button size="sm" variant="secondary" disabled={item.isInProgress || isBusy || !item.canRetry} onClick={handleRetry}>{isRetrying ? "Retrying…" : "Retry"}</Button>
        <Button size="sm" variant="ghost" disabled={isBusy} onClick={handleDismiss}>Dismiss</Button>
      </ListItemCard.Trailing>
    </ListItemCard.Root>
  )
}
