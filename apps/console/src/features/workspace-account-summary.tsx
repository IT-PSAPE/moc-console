import { Avatar } from '@moc/ui/components/display/avatar'
import { ListItemCard } from '@moc/ui/components/display/list-item-card'
import { Label } from '@moc/ui/components/display/text'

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
                <div className="flex min-w-0 items-center gap-2">
                    <ListItemCard.Title>{displayName}</ListItemCard.Title>
                    {roleName && <Label.xs className="shrink-0 text-tertiary">{roleName}</Label.xs>}
                </div>
                <ListItemCard.Subtitle>{email}</ListItemCard.Subtitle>
            </ListItemCard.Content>
        </ListItemCard.Root>
    )
}
