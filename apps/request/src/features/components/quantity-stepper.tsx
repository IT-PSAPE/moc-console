import { Button } from '@moc/ui/components/controls/button'
import { Label } from '@moc/ui/components/display/text'
import { Minus, Plus } from '@moc/ui/icons'

type QuantityStepperProps = {
  label: string
  value: number
  max: number
  onChange: (label: string, value: number) => void
  focusId?: string
}

export function QuantityStepper({ label, value, max, onChange, focusId }: QuantityStepperProps) {
  function decrease() {
    onChange(label, value - 1)
  }

  function increase() {
    onChange(label, value + 1)
  }

  return (
    <div role="group" aria-label={label} data-selected={value > 0 || undefined} className="flex items-center justify-between gap-3 rounded-lg border border-secondary py-1.5 pr-1.5 pl-3 data-[selected]:border-brand">
      <Label.sm className="min-w-0 [overflow-wrap:anywhere]">{label}</Label.sm>
      <div className="flex shrink-0 items-center gap-1">
        <Button.Icon variant="ghost" size="sm" icon={<Minus />} aria-label={`Decrease ${label}`} disabled={value <= 0} onClick={decrease} />
        <Label.sm role="status" className="w-6 text-center tabular-nums">{value}</Label.sm>
        <Button.Icon id={focusId} variant="ghost" size="sm" icon={<Plus />} aria-label={`Increase ${label}`} disabled={value >= max} onClick={increase} />
      </div>
    </div>
  )
}
