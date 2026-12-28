import { MetaRow } from '@moc/ui/components/display/meta-row'
import { Label } from '@moc/ui/components/display/text'
import { User, Calendar, CalendarCheck, File as Page } from '@moc/ui/icons'
import { Divider } from '@moc/ui/components/display/divider'
import { RequestedEquipmentSummary } from './requested-equipment-summary'
import type { BookingFormData } from '@/types/booking'

type BookingReviewProps = {
  data: BookingFormData
  checkoutLabel: string
  expectedReturnLabel: string
}

export function BookingReview({ data, checkoutLabel, expectedReturnLabel }: BookingReviewProps) {
  return (
    <div className="flex min-w-0 flex-col gap-4 [overflow-wrap:anywhere]">
      <section className="flex flex-col gap-3">
        <Label.xs className="text-tertiary uppercase tracking-wider">Equipment request summary</Label.xs>
        <div className="flex flex-col gap-3">
          <MetaRow icon={<Page />} label="Title">{data.title}</MetaRow>
          <MetaRow icon={<User />} label="Requested by">{data.bookedBy}</MetaRow>
          <MetaRow icon={<Calendar />} label="Checkout">{checkoutLabel}</MetaRow>
          <MetaRow icon={<CalendarCheck />} label="Expected return">{expectedReturnLabel}</MetaRow>
        </div>
      </section>
      <Divider />
      <RequestedEquipmentSummary requestedEquipment={data.requestedEquipment} requestedEquipmentQuantities={data.requestedEquipmentQuantities} otherEquipment={data.otherEquipment} />
    </div>
  )
}
