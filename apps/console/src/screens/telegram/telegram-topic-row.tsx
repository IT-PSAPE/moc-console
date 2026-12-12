import { Button } from '@moc/ui/components/controls/button'
import { ListItemCard } from '@moc/ui/components/display/list-item-card'
import { Link, LockSimple } from '@moc/ui/icons'
import type { TelegramGroup, TelegramGroupTopic } from '@/data/fetch-telegram-groups'

type TelegramTopicRowProps = {
    group: TelegramGroup
    topic: TelegramGroupTopic
    onOpenConnect: (group: TelegramGroup, threadId: number | null, topicName: string | null) => void
}

export function TelegramTopicRow({ group, topic, onOpenConnect }: TelegramTopicRowProps) {
    function handleOpenConnect() {
        onOpenConnect(group, topic.threadId, topic.name || null)
    }

    return (
        <ListItemCard.Root className="flex-nowrap py-3">
            <ListItemCard.Content>
                <ListItemCard.Title>{topic.name || '(unnamed)'}</ListItemCard.Title>
                {topic.closed && <ListItemCard.Meta><ListItemCard.MetaItem icon={<LockSimple />}>Closed</ListItemCard.MetaItem></ListItemCard.Meta>}
            </ListItemCard.Content>
            <Button.Icon
                size="sm"
                variant="ghost"
                icon={<Link />}
                disabled={!group.active || topic.closed}
                onClick={handleOpenConnect}
                aria-label={`Connect events to ${topic.name || `topic ${topic.threadId}`}`}
            />
        </ListItemCard.Root>
    )
}
