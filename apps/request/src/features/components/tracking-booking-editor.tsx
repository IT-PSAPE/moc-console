import type { TrackingEditGuard } from "@/features/hooks/use-tracking-editor"
import type { FormEvent } from "react"
import { BookingDetails } from "@/features/components/booking-details"
import { BookingEquipmentPicker } from "@/features/components/booking-equipment-picker"
import { StepErrorSummary } from "@/features/components/step-error-summary"
import { TrackingEditorActions } from "@/features/components/tracking-editor-actions"
import { useTrackingBookingEditor } from "@/features/hooks/use-tracking-booking-editor"
import type { TrackingBookingResult, TrackingResult } from "@/types/tracking"

type TrackingBookingEditorProps = {
  result: TrackingBookingResult
  onSaved: (submission: TrackingResult) => void
  onCancel: () => void
  registerEditorGuard: (guard: TrackingEditGuard | null) => void
  onRefreshed: (submission: TrackingResult) => void
}

export function TrackingBookingEditor({ result, onSaved, onCancel, onRefreshed, registerEditorGuard }: TrackingBookingEditorProps) {
  const editor = useTrackingBookingEditor(result, onSaved, onRefreshed)

  function handleOtherEquipmentChange(value: string) {
    editor.actions.setField("otherEquipment", value)
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void editor.actions.save()
  }

  return (
    <form className="flex flex-col gap-6 animate-slide-in" noValidate onSubmit={handleSubmit}>
      <StepErrorSummary errors={editor.state.validationErrors} />
      <BookingDetails data={editor.state.data} onChange={editor.actions.setField} onCheckedOutAtPartsChange={editor.actions.setCheckedOutAtParts} onExpectedReturnAtPartsChange={editor.actions.setExpectedReturnAtParts} errors={editor.state.validationErrors} orderError={editor.state.orderError} />
      <BookingEquipmentPicker selected={editor.state.data.requestedEquipment} quantities={editor.state.data.requestedEquipmentQuantities} onQuantityChange={editor.actions.changeEquipmentQuantity} otherEquipment={editor.state.data.otherEquipment} onOtherChange={handleOtherEquipmentChange} errors={editor.state.validationErrors} required={editor.state.equipmentRequired} />
      <TrackingEditorActions {...editor.state} onCancel={onCancel} onSave={editor.actions.save} onRefresh={editor.actions.refresh} registerEditorGuard={registerEditorGuard} />
    </form>
  )
}
