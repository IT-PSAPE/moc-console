import { useState } from "react"
import { ConfirmationDialog } from "@moc/ui/components/overlays/confirmation-dialog"
import { PublicFlow } from "@/features/components/public-flow"
import { useMiniAppContext } from "@/features/telegram/mini-app-context"
import { EntityActionButton } from "./entity-action-button"
import type { MiniAppAction, TelegramAction, TelegramActionEntityType } from "@moc/notifications"

const DESTRUCTIVE_ACTIONS: ReadonlySet<TelegramAction> = new Set(["reject"])

type EntityActionsProps = {
  entityType: TelegramActionEntityType
  entityId: string
  actions: MiniAppAction[]
}

export function EntityActions({ entityType, entityId, actions }: EntityActionsProps) {
  const { state, actions: { runAction } } = useMiniAppContext()
  const mutationPending = state.pendingMutation !== null
  const [confirmAction, setConfirmAction] = useState<MiniAppAction | null>(null)

  function requestAction(action: MiniAppAction) {
    if (DESTRUCTIVE_ACTIONS.has(action.action)) {
      setConfirmAction(action)
      return
    }
    void runAction(entityType, entityId, action.action)
  }

  function handleConfirmOpenChange(open: boolean) {
    if (!open) {
      setConfirmAction(null)
    }
  }

  function handleConfirm() {
    if (!confirmAction) {
      return
    }
    void runAction(entityType, entityId, confirmAction.action)
    setConfirmAction(null)
  }

  function renderAction(action: MiniAppAction) {
    return <EntityActionButton key={action.action} action={action} disabled={mutationPending} onRequest={requestAction} />
  }

  if (actions.length === 0) {
    return null
  }

  return (
    <>
      <PublicFlow.Actions className="mt-0" aria-busy={state.pendingMutation === "action" || undefined}>
        {actions.map(renderAction)}
      </PublicFlow.Actions>

      <ConfirmationDialog
        open={confirmAction !== null}
        onOpenChange={handleConfirmOpenChange}
        title={`${confirmAction?.label ?? "Confirm"}?`}
        description="This can't be undone from here."
        confirmLabel={confirmAction?.label ?? "Confirm"}
        isConfirming={mutationPending}
        onConfirm={handleConfirm}
      />
    </>
  )
}
