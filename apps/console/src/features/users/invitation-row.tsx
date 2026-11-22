import { Button } from "@moc/ui/components/controls/button"
import { Alert } from "@moc/ui/components/feedback/alert"
import { ListItemCard } from "@moc/ui/components/display/list-item-card"
import { Envelope as Mail } from '@moc/ui/icons'
import { RoleBadge } from "./role-badge"

type InvitationRowProps = {
  email: string
  roleName: string | undefined
  formattedExpiry: string
  busyAction: "resend" | "revoke" | null
  disabled: boolean
  error: { title: string; description: string } | null
  onResend: () => void
  onRevoke: () => void
}

export function InvitationRow({ email, roleName, formattedExpiry, busyAction, disabled, error, onResend, onRevoke }: InvitationRowProps) {
  return (
    <ListItemCard.Root>
      <ListItemCard.Leading><Mail aria-hidden="true" /></ListItemCard.Leading>
      <ListItemCard.Content>
        <ListItemCard.Title>{email}</ListItemCard.Title>
        <ListItemCard.Subtitle>{formattedExpiry}</ListItemCard.Subtitle>
      </ListItemCard.Content>
      <ListItemCard.Trailing>
        <RoleBadge name={roleName} />
        <Button size="sm" variant="secondary" disabled={disabled} onClick={onResend}>
          {busyAction === "resend" ? "Resending…" : "Resend"}
        </Button>
        <Button size="sm" variant="danger-secondary" disabled={disabled} onClick={onRevoke}>
          {busyAction === "revoke" ? "Revoking…" : "Revoke"}
        </Button>
      </ListItemCard.Trailing>
      {error && <Alert {...error} variant="error" className="w-full" />}
    </ListItemCard.Root>
  )
}
