import { Button } from "@moc/ui/components/controls/button"
import { Dropdown } from "@moc/ui/components/overlays/dropdown"
import { DotsThreeVertical as MoreVert, PencilSimple as EditPencil, Trash } from "@moc/ui/icons"

type ProviderRecordAction = {
  label: string
  onSelect: () => void
}

type ProviderRecordActionsProps = {
  recordLabel: "stream" | "meeting"
  editAction?: ProviderRecordAction
  remoteDeleteAction?: ProviderRecordAction
  localRemoveAction?: ProviderRecordAction
}

export function ProviderRecordActions({ recordLabel, editAction, remoteDeleteAction, localRemoveAction }: ProviderRecordActionsProps) {
  const hasMenuActions = Boolean(remoteDeleteAction || localRemoveAction)

  return (
    <>
      {editAction ? (
        <Button aria-label={`Edit ${recordLabel}`} variant="primary" icon={<EditPencil />} onClick={editAction.onSelect}>
          {editAction.label}
        </Button>
      ) : null}
      {hasMenuActions ? (
        <Dropdown placement="bottom-end">
          <Dropdown.Trigger>
            <Button.Icon aria-label={`More ${recordLabel} actions`} variant="secondary" icon={<MoreVert />} />
          </Dropdown.Trigger>
          <Dropdown.Panel aria-label={`${recordLabel[0].toUpperCase()}${recordLabel.slice(1)} actions`}>
            {localRemoveAction ? (
              <Dropdown.Item onSelect={localRemoveAction.onSelect}>
                <Trash className="size-4" />
                {localRemoveAction.label}
              </Dropdown.Item>
            ) : null}
            {remoteDeleteAction && localRemoveAction ? <Dropdown.Separator /> : null}
            {remoteDeleteAction ? (
              <Dropdown.Item onSelect={remoteDeleteAction.onSelect}>
                <Trash className="size-4 text-error" />
                <span className="text-error">{remoteDeleteAction.label}</span>
              </Dropdown.Item>
            ) : null}
          </Dropdown.Panel>
        </Dropdown>
      ) : null}
    </>
  )
}
