import { MetaRow } from '@moc/ui/components/display/meta-row'
import { Divider } from '@moc/ui/components/display/divider'
import { Label, Paragraph } from '@moc/ui/components/display/text'
import { UsersThree as Group, MapPin, Clock, Target as Archery, Lightbulb as LightBulb, Wrench, GitBranch } from '@phosphor-icons/react'
import type { RequestFormData } from '@/types/request'

type RequestDetailsSummaryProps = Pick<RequestFormData, 'who' | 'what' | 'whenText' | 'whereText' | 'why' | 'how'> & {
  flow: string | null
}

export function RequestDetailsSummary({ who, what, whenText, whereText, why, how, flow }: RequestDetailsSummaryProps) {
  return (
    <>
      <section className="flex min-w-0 flex-col gap-3 [overflow-wrap:anywhere]">
        <Label.xs className="text-tertiary uppercase tracking-wider">Details</Label.xs>
        <div className="flex flex-col gap-3 whitespace-pre-wrap">
          <MetaRow icon={<Group />} label="Who"><Label.sm>{who}</Label.sm></MetaRow>
          <MetaRow icon={<Archery />} label="What"><Label.sm>{what}</Label.sm></MetaRow>
          <MetaRow icon={<Clock />} label="When"><Label.sm>{whenText}</Label.sm></MetaRow>
          <MetaRow icon={<MapPin />} label="Where"><Label.sm>{whereText}</Label.sm></MetaRow>
          <MetaRow icon={<LightBulb />} label="Why"><Label.sm>{why}</Label.sm></MetaRow>
          <MetaRow icon={<Wrench />} label="How"><Label.sm>{how}</Label.sm></MetaRow>
        </div>
      </section>
      {flow && (
        <>
          <Divider />
          <section className="flex min-w-0 flex-col gap-3">
            <Label.xs className="text-tertiary uppercase tracking-wider">Flow of events</Label.xs>
            <div className="flex min-w-0 items-start gap-2">
              <GitBranch className="size-4 text-tertiary mt-0.5 shrink-0" />
              <Paragraph.sm className="min-w-0 flex-1 whitespace-pre-wrap [overflow-wrap:anywhere]">{flow}</Paragraph.sm>
            </div>
          </section>
        </>
      )}
    </>
  )
}
