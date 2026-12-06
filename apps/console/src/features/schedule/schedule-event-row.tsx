import { Link } from 'react-router-dom'
import { InteractiveSurface } from '@moc/ui/components/controls/interactive-surface'
import { ListItemCard } from '@moc/ui/components/display/list-item-card'
import { Label } from '@moc/ui/components/display/text'
import type { ScheduleAgendaItem } from './schedule-agenda'
import { scheduleItemIcons } from './schedule-item-icons'
import { scheduleAttentionTone, scheduleItemTones } from './schedule-item-tones'

export function ScheduleEventRow({ item, returnTo }: { item: ScheduleAgendaItem; returnTo: string }) {
  const Icon = scheduleItemIcons[item.kind]
  const tone = item.attention ? scheduleAttentionTone : scheduleItemTones[item.kind]
  return <InteractiveSurface.CardLink render={<Link to={item.href} state={{ returnTo }} />} aria-label={item.accessibleLabel} className="block min-w-0">
    <ListItemCard.Root className="flex-nowrap items-start py-2.5">
      <ListItemCard.Leading className={tone}><Icon aria-hidden="true" /></ListItemCard.Leading>
      <ListItemCard.Content className="basis-0">
        <ListItemCard.Title className="flex items-baseline gap-2" title={item.title}>
          <span className="min-w-0 flex-1 truncate">{item.title}</span>
          <Label.xs className="shrink-0 font-normal text-tertiary tabular-nums">{item.timeLabel}</Label.xs>
        </ListItemCard.Title>
        <ListItemCard.Subtitle className="whitespace-normal" title={item.detail}><span className="line-clamp-2">{item.attention ? <><Label.sm className="font-medium text-error">{item.attention}</Label.sm> · {item.detail}</> : item.detail}</span></ListItemCard.Subtitle>
      </ListItemCard.Content>
    </ListItemCard.Root>
  </InteractiveSurface.CardLink>
}
