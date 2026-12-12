import { Link } from 'react-router-dom'
import { CaretRight as NavArrowRight, PencilSimple } from '@moc/ui/icons'
import { ListItemCard } from '@moc/ui/components/display/list-item-card'
import { InteractiveSurface } from '@moc/ui/components/controls/interactive-surface'
import type { MessageType } from '@moc/notifications'
import { routes } from '@/screens/console-routes'
import { messageTypeMeta } from './meta'

type MessageTemplateRowProps = {
    type: MessageType
    customised: boolean
}

export function MessageTemplateRow({ type, customised }: MessageTemplateRowProps) {
    const meta = messageTypeMeta(type)
    const accessibleLabel = customised ? `${meta.label}, customised` : meta.label
    const path = `/${routes.messageTemplateDetail.replace(':messageType', encodeURIComponent(type))}`
    return (
        <InteractiveSurface.CardLink render={<Link to={path} />} aria-label={accessibleLabel}>
            <ListItemCard.Root>
                <ListItemCard.Content>
                    <ListItemCard.Title>{meta.label}</ListItemCard.Title>
                    <ListItemCard.Meta>
                        <ListItemCard.MetaItem>{meta.description}</ListItemCard.MetaItem>
                        {customised && <ListItemCard.MetaItem icon={<PencilSimple />}>Customised</ListItemCard.MetaItem>}
                    </ListItemCard.Meta>
                </ListItemCard.Content>
                <ListItemCard.Trailing className="@max-[36rem]/row:basis-auto @max-[36rem]/row:justify-end">
                    <NavArrowRight className="size-4 shrink-0 text-quaternary" aria-hidden="true" />
                </ListItemCard.Trailing>
            </ListItemCard.Root>
        </InteractiveSurface.CardLink>
    )
}
