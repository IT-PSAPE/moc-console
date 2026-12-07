import { Button } from '@moc/ui/components/controls/button'
import { DividedList } from '@moc/ui/components/display/divided-list'
import { ListItemCard } from '@moc/ui/components/display/list-item-card'
import { Label } from '@moc/ui/components/display/text'
import { Calendar, ClipboardText, X as Xmark } from '@moc/ui/icons'
import { formatShortDate } from '@moc/utils/date-format'
import { SUBMISSION_KIND_LABELS } from '@/features/constants'
import type { RecentSubmission } from '@/data/recent-submissions'

type RecentSubmissionsProps = {
  items: readonly RecentSubmission[]
  onSelect: (code: string) => void
  onRemove: (code: string) => void
}

export function RecentSubmissions({ items, onSelect, onRemove }: RecentSubmissionsProps) {
  function renderItem({ code, type, title, submittedAt }: RecentSubmission) {
    function handleSelect() {
      onSelect(code)
    }

    function handleRemove() {
      onRemove(code)
    }

    return (
      <ListItemCard.Root key={code}>
        <Button.Surface aria-label={`Look up ${title || code}`} className="min-w-0 flex-1 cursor-pointer rounded-lg text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-brand" onClick={handleSelect}>
          <ListItemCard.Content className="basis-auto">
            <ListItemCard.Title>{title || code}</ListItemCard.Title>
            <ListItemCard.Meta>
              <ListItemCard.MetaItem icon={<ClipboardText />}>{SUBMISSION_KIND_LABELS[type]}</ListItemCard.MetaItem>
              <ListItemCard.MetaItem icon={<Calendar />}>{formatShortDate(submittedAt)}</ListItemCard.MetaItem>
            </ListItemCard.Meta>
          </ListItemCard.Content>
        </Button.Surface>
        <Button.Icon variant="ghost" size="sm" icon={<Xmark />} aria-label={`Remove ${title || code}`} onClick={handleRemove} />
      </ListItemCard.Root>
    )
  }

  if (items.length === 0) return null

  return (
    <section aria-labelledby="recent-submissions-heading" className="flex min-w-0 flex-col gap-2">
      <Label.xs id="recent-submissions-heading" className="text-tertiary uppercase tracking-wider">Recent</Label.xs>
      <DividedList>{items.map(renderItem)}</DividedList>
    </section>
  )
}
