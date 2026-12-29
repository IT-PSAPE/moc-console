import { PrefetchLink } from '@/components/routing/prefetch-link'
import { InteractiveSurface } from '@moc/ui/components/controls/interactive-surface'
import { ListItemCard } from '@moc/ui/components/display/list-item-card'
import { Clock } from '@moc/ui/icons'
import type { ScheduleAgendaItem } from './schedule-agenda'
import { scheduleItemIcons } from './schedule-item-icons'

// One agenda row: title (+ issue marker), then when and what. The kind's icon
// sits on the detail instead of a leading tile, so every list row has the same shape.
export function ScheduleEventRow({ item, returnTo }: { item: ScheduleAgendaItem; returnTo: string }) {
  const KindIcon = scheduleItemIcons[item.kind]
  return <InteractiveSurface.CardLink render={<PrefetchLink to={item.href} state={{ returnTo }} />} aria-label={item.accessibleLabel} className="block min-w-0">
    <ListItemCard.Root>
      <ListItemCard.Content>
        <ListItemCard.TitleRow>
          <ListItemCard.Title title={item.title}>{item.title}</ListItemCard.Title>
          {item.attention && <ListItemCard.Issue label={item.attention} />}
        </ListItemCard.TitleRow>
        <ListItemCard.Meta>
          <ListItemCard.MetaItem icon={<Clock />} className="tabular-nums">{item.timeLabel}</ListItemCard.MetaItem>
          <ListItemCard.MetaItem icon={<KindIcon />} title={item.detail}>{item.detail}</ListItemCard.MetaItem>
        </ListItemCard.Meta>
      </ListItemCard.Content>
    </ListItemCard.Root>
  </InteractiveSurface.CardLink>
}
