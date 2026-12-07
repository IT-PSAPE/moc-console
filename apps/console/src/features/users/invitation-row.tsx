import { Button } from "@moc/ui/components/controls/button"
import { ListItemCard } from "@moc/ui/components/display/list-item-card"
import { Clock, Shield } from '@moc/ui/icons'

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
      <ListItemCard.Content>
        <ListItemCard.TitleRow>
          <ListItemCard.Title>{email}</ListItemCard.Title>
          {error && <ListItemCard.Issue label={error.description} />}
        </ListItemCard.TitleRow>
        <ListItemCard.Meta>
          <ListItemCard.MetaItem icon={<Shield />}>{roleName ?? "No role"}</ListItemCard.MetaItem>
          <ListItemCard.MetaItem icon={<Clock />}>{formattedExpiry}</ListItemCard.MetaItem>
        </ListItemCard.Meta>
      </ListItemCard.Content>
      <ListItemCard.Trailing>
        <Button size="sm" variant="secondary" disabled={disabled} onClick={onResend}>
          {busyAction === "resend" ? "Resending…" : "Resend"}
        </Button>
        <Button size="sm" variant="danger-secondary" disabled={disabled} onClick={onRevoke}>
          {busyAction === "revoke" ? "Revoking…" : "Revoke"}
        </Button>
      </ListItemCard.Trailing>
    </ListItemCard.Root>
  )
}
