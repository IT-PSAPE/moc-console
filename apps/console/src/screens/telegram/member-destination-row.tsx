import { Button } from '@moc/ui/components/controls/button'
import { ListItemCard } from '@moc/ui/components/display/list-item-card'
import { UserAvatar } from '@moc/ui/components/display/user-avatar'
import type { UserWithRole } from '@/data/fetch-users'
import { Link, Envelope } from '@moc/ui/icons'

type MemberDestinationRowProps = { user: UserWithRole; onOpenConnect: (user: UserWithRole) => void }

export function MemberDestinationRow({ user, onOpenConnect }: MemberDestinationRowProps) {
  function handleOpenConnect() {
    onOpenConnect(user)
  }

  return (
    <ListItemCard.Root>
      <ListItemCard.Leading className="bg-transparent"><UserAvatar user={user} size="sm" /></ListItemCard.Leading>
      <ListItemCard.Content>
        <ListItemCard.Title>{user.name} {user.surname}</ListItemCard.Title>
        <ListItemCard.Meta>
          <ListItemCard.MetaItem icon={<Envelope />}>{user.email}</ListItemCard.MetaItem>
        </ListItemCard.Meta>
      </ListItemCard.Content>
      <ListItemCard.Accessory>
        <Button.Icon size="sm" variant="ghost" icon={<Link />} onClick={handleOpenConnect} aria-label={`Connect events to ${user.name} ${user.surname}`} />
      </ListItemCard.Accessory>
    </ListItemCard.Root>
  )
}
