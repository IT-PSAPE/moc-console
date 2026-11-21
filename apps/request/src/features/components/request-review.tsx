import { Badge } from '@moc/ui/components/display/badge'
import { MetaRow } from '@moc/ui/components/display/meta-row'
import { Divider } from '@moc/ui/components/display/divider'
import { Label } from '@moc/ui/components/display/text'
import { User, File as Page, Calendar, Tag as LabelIcon } from '@phosphor-icons/react'
import type { RequestFormData } from '@/types/request'
import { RequestDetailsSummary } from './request-details-summary'

export function RequestReview({ data, categoryName, dueDateLabel }: { data: RequestFormData; categoryName: string; dueDateLabel: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-5 [overflow-wrap:anywhere]">
      <section className="flex flex-col gap-3">
        <Label.xs className="text-tertiary uppercase tracking-wider">Basic info</Label.xs>
        <div className="flex flex-col gap-3">
          <MetaRow icon={<Page />} label="Title">
            <Label.sm>{data.title}</Label.sm>
          </MetaRow>
          <MetaRow icon={<User />} label="Requested by">
            <Label.sm>{data.requestedBy}</Label.sm>
          </MetaRow>
          <MetaRow icon={<LabelIcon />} label="Category">
            <Badge label={categoryName || data.category} color="blue" variant="outline" className="max-w-full" />
          </MetaRow>
          <MetaRow icon={<Calendar />} label="Due date">
            <Label.sm>{dueDateLabel}</Label.sm>
          </MetaRow>
        </div>
      </section>

      <Divider />

      <RequestDetailsSummary {...data} />
    </div>
  )
}
