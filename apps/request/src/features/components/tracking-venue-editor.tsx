import type { FormEvent } from "react"
import type { TrackingEditGuard } from "@/features/hooks/use-tracking-editor"
import { VenueBookingDetails } from "@/features/components/venue-booking-details"
import { StepErrorSummary } from "@/features/components/step-error-summary"
import { TrackingEditorActions } from "@/features/components/tracking-editor-actions"
import { useTrackingVenueEditor } from "@/features/hooks/use-tracking-venue-editor"
import type { TrackingResult, TrackingVenueBookingResult } from "@/types/tracking"

type TrackingVenueEditorProps = {
  result: TrackingVenueBookingResult
  onSaved: (submission: TrackingResult) => void
  onCancel: () => void
  onRefreshed: (submission: TrackingResult) => void
  registerEditorGuard: (guard: TrackingEditGuard | null) => void
}

export function TrackingVenueEditor({ result, onSaved, onCancel, onRefreshed, registerEditorGuard }: TrackingVenueEditorProps) {
  const editor = useTrackingVenueEditor(result, onSaved, onRefreshed)
  const availability = editor.state.availability

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void editor.actions.save()
  }

  return (
    <form className="flex flex-col gap-6 animate-slide-in" noValidate onSubmit={handleSubmit}>
      <StepErrorSummary errors={editor.state.validationErrors} />
      <VenueBookingDetails
        data={editor.state.data}
        venues={availability.venues}
        events={availability.events}
        listsLoading={availability.listsLoading}
        listsError={availability.listsError}
        onRetryLists={editor.actions.retryLists}
        slots={availability.slots}
        selectedSlotIds={editor.state.selectedSlotIds}
        slotsLoading={availability.slotsLoading}
        slotsError={availability.slotsError}
        onRetrySlots={editor.actions.retrySlots}
        timeZone={availability.timeZone ?? result.timeZone}
        today={availability.today}
        onChange={editor.actions.setField}
        onVenueChange={editor.actions.setVenue}
        onEventChange={editor.actions.setEvent}
        onDateChange={editor.actions.setBookingDate}
        onSlotsChange={editor.actions.setSlots}
        onRecurrenceChange={editor.actions.setRecurrence}
        errors={editor.state.validationErrors}
      />
      <TrackingEditorActions {...editor.state} onCancel={onCancel} onSave={editor.actions.save} onRefresh={editor.actions.refresh} registerEditorGuard={registerEditorGuard} />
    </form>
  )
}
