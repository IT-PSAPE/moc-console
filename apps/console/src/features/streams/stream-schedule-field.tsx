import { Check, X as Xmark } from '@moc/ui/icons'
import { Button } from '@moc/ui/components/controls/button'
import { DateTimeFields } from '@moc/ui/components/form/date-time-fields'
import type { useStreamScheduleEdit } from './use-stream-schedule-edit'

type StreamScheduleFieldProps = { schedule: ReturnType<typeof useStreamScheduleEdit> }

export function StreamScheduleField({ schedule }: StreamScheduleFieldProps) {
  const { state, actions } = schedule
  return (
    <div className="flex w-full min-w-0 flex-col gap-1">
      <DateTimeFields ariaLabel="Scheduled start" name="stream-scheduled-start" value={state.value} draftValue={state.parts} onDraftChange={actions.change} errorText={state.error} disabled={state.isSaving} style="ghost" fieldLabels="hidden" />
      {state.isDirty ? (
        <div className="flex gap-1">
          <Button.Icon aria-label="Save scheduled start" variant="secondary" size="sm" icon={<Check />} onClick={actions.commit} disabled={state.isSaving || !state.canCommit} />
          <Button.Icon aria-label="Discard scheduled start change" variant="ghost" size="sm" icon={<Xmark />} onClick={actions.cancel} disabled={state.isSaving} />
        </div>
      ) : null}
    </div>
  )
}
