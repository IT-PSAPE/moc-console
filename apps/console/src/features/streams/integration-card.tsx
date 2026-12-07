import { Button } from "@moc/ui/components/controls/button"
import { Paragraph } from "@moc/ui/components/display/text"
import { ListItemCard } from "@moc/ui/components/display/list-item-card"
import { Skeleton } from "@moc/ui/components/feedback/skeleton"
import { ConfirmationDialog } from "@moc/ui/components/overlays/confirmation-dialog"
import { Link, ArrowsClockwise as RefreshDouble, LinkBreak as LinkSlash } from '@moc/ui/icons'
import { useState, type ReactNode } from "react"

type IntegrationCardProps = {
  icon: ReactNode
  name: string
  isLoading: boolean
  isConnected: boolean
  accountLabel: string | null
  canManage: boolean
  onConnect: () => void
  onDisconnect: () => void
  isDisconnecting: boolean
  // Connected but the stored authorization is dead — surface a
  // Reconnect affordance instead of a healthy "Connected" state.
  needsReauth?: boolean
}

export function IntegrationCard({ icon, name, isLoading, isConnected, accountLabel, canManage, onConnect, onDisconnect, isDisconnecting, needsReauth = false }: IntegrationCardProps) {
  // Disconnecting revokes the provider authorization immediately, so the
  // button only opens a confirmation; the dialog's confirm performs it.
  const [confirmOpen, setConfirmOpen] = useState(false)

  function openDisconnectConfirm() {
    setConfirmOpen(true)
  }

  function handleConfirmDisconnect() {
    setConfirmOpen(false)
    onDisconnect()
  }

  // An expired authorization is the one connection problem worth flagging; the
  // Reconnect and Disconnect buttons already say what can be done about it.
  const isExpired = isConnected && needsReauth

  if (isLoading) {
    return (
      <ListItemCard.Root aria-busy="true" className="portrait:flex-col portrait:items-stretch">
        <ListItemCard.Leading className="size-10 rounded-lg border border-secondary bg-primary">{icon}</ListItemCard.Leading>
        <ListItemCard.Content>
          <ListItemCard.Title>{name}</ListItemCard.Title>
          <span role="status" className="sr-only">Loading {name} connection</span>
          <Skeleton className="h-4 w-24" />
        </ListItemCard.Content>
        {canManage ? <ListItemCard.Trailing><Skeleton className="h-control w-28" /></ListItemCard.Trailing> : null}
      </ListItemCard.Root>
    )
  }

  return (
    <ListItemCard.Root className="portrait:flex-col portrait:items-stretch">
      <ListItemCard.Leading className="size-10 rounded-lg border border-secondary bg-primary">
        {icon}
      </ListItemCard.Leading>
      <ListItemCard.Content>
        <ListItemCard.TitleRow>
          <ListItemCard.Title>{isConnected ? accountLabel ?? name : name}</ListItemCard.Title>
          {isExpired && <ListItemCard.Issue label="Reconnect required · authorization expired" />}
        </ListItemCard.TitleRow>
        {!isExpired && (
          <ListItemCard.Meta>
            <ListItemCard.MetaItem icon={isConnected ? <Link /> : <LinkSlash />}>{isConnected ? "Connected" : "Not connected"}</ListItemCard.MetaItem>
          </ListItemCard.Meta>
        )}
      </ListItemCard.Content>

      <ListItemCard.Trailing>
        {canManage && (
          isConnected ? (
            <>
              {needsReauth && (
                <Button variant="secondary" onClick={onConnect} icon={<RefreshDouble />}>
                  Reconnect
                </Button>
              )}
              <Button variant="danger-secondary" onClick={openDisconnectConfirm} disabled={isDisconnecting} icon={<LinkSlash />}>
                {isDisconnecting ? "Disconnecting…" : "Disconnect"}
              </Button>
              <ConfirmationDialog
                open={confirmOpen}
                onOpenChange={setConfirmOpen}
                title={`Disconnect ${name}?`}
                description={`${accountLabel ?? name} will be disconnected from this workspace. Streams and meetings that depend on it stop syncing until it is connected again.`}
                confirmLabel="Disconnect"
                isConfirming={isDisconnecting}
                onConfirm={handleConfirmDisconnect}
              />
            </>
          ) : (
            <Button variant="secondary" onClick={onConnect} icon={<Link />}>
              Connect
            </Button>
          )
        )}

        {!canManage && !isConnected && (
          <Paragraph.xs className="text-quaternary">Admin required</Paragraph.xs>
        )}
      </ListItemCard.Trailing>
    </ListItemCard.Root>
  )
}
