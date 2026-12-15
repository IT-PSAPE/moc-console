import { GroupedList } from "@moc/ui/components/display/grouped-list"
import { Label } from "@moc/ui/components/display/text"
import { ConfirmationDialog } from "@moc/ui/components/overlays/confirmation-dialog"
import type { PendingCreationItem } from "./pending-creation-item"
import { PendingCreationRow } from "./pending-creation-row"

type PendingCreationsListProps = {
  items: PendingCreationItem[]
  retryingId: string | null
  isBusy: boolean
  dismissTarget: PendingCreationItem | null
  dismissOpen: boolean
  dismissError: string | null
  onRetry: (item: PendingCreationItem) => void
  onDismiss: (item: PendingCreationItem) => void
  onDismissOpenChange: (open: boolean) => void
  onConfirmDismiss: () => void
}

export function PendingCreationsList({ items, retryingId, isBusy, dismissTarget, dismissOpen, dismissError, onRetry, onDismiss, onDismissOpenChange, onConfirmDismiss }: PendingCreationsListProps) {
  function renderItem(item: PendingCreationItem) {
    return <PendingCreationRow key={item.id} item={item} isRetrying={retryingId === item.id} isBusy={isBusy} onRetry={onRetry} onDismiss={onDismiss} />
  }

  return (
    <>
      <GroupedList.Group aria-label="Pending creations">
        <GroupedList.Header><Label.xs>Pending</Label.xs></GroupedList.Header>
        <GroupedList.Content>{items.map(renderItem)}</GroupedList.Content>
      </GroupedList.Group>
      <ConfirmationDialog
        open={dismissOpen}
        onOpenChange={onDismissOpenChange}
        title="Dismiss this creation?"
        description={`“${dismissTarget?.title ?? ""}” won't be created.`}
        confirmLabel="Dismiss"
        isConfirming={isBusy}
        errorText={dismissError ?? undefined}
        onConfirm={onConfirmDismiss}
      />
    </>
  )
}
