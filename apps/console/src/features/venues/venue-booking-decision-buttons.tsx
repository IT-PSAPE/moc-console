import { Check, X as Xmark } from '@moc/ui/icons'
import { Button } from '@moc/ui/components/controls/button'

type VenueBookingDecisionButtonsProps = { onApprove: () => void; onReject: () => void; disabled: boolean; size?: 'sm' | 'md' }

export function VenueBookingDecisionButtons({ onApprove, onReject, disabled, size = 'md' }: VenueBookingDecisionButtonsProps) {
  return <>
    <Button variant="danger-secondary" size={size} icon={<Xmark />} onClick={onReject} disabled={disabled}>Reject</Button>
    <Button size={size} icon={<Check />} onClick={onApprove} disabled={disabled}>Approve</Button>
  </>
}
