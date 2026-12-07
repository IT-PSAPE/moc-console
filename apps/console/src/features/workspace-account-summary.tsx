import { Avatar } from '@moc/ui/components/display/avatar'
import { ListItemCard } from '@moc/ui/components/display/list-item-card'

type WorkspaceAccountSummaryProps = {
    avatarUrl: string
    displayName: string
    email: string
    initials: string
    roleName: string
}

export function WorkspaceAccountSummary({ avatarUrl, displayName, email, initials, roleName }: WorkspaceAccountSummaryProps) {
    return (
        <ListItemCard.Root className="items-center gap-2 px-2 py-2">
            <Avatar src={avatarUrl} name={initials} size="sm" />
            <ListItemCard.Content>
                <ListItemCard.Title>{displayName}</ListItemCard.Title>
                <ListItemCard.Meta>
                    <ListItemCard.MetaItem>{email}</ListItemCard.MetaItem>
                    {roleName && <ListItemCard.MetaItem>{roleName}</ListItemCard.MetaItem>}
                </ListItemCard.Meta>
            </ListItemCard.Content>
        </ListItemCard.Root>
    )
}
