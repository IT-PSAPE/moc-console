import { Combobox } from "@moc/ui/components/form/combobox"
import { FormField } from "@moc/ui/components/form/form-field"
import { Paragraph } from "@moc/ui/components/display/text"
import {
  notifyDestinationKey,
  sameNotifyDestination,
  type NotifyDestination,
} from "@moc/types/streams"
import { useNotifyDestinations } from "./use-notify-destinations"
import type { ReactNode } from "react"

// Overrides where the creation notification for this stream/meeting is sent.
//
// Empty selection = the workspace's Settings routing decides, including
// sending nothing when no route is configured. A non-empty selection replaces
// that routing entirely for this one notification — it does not add to it.

export type DestinationOption = NotifyDestination & {
  /** "Group" or "Group › Topic", shown in the list and on the chip. */
  label: string
  groupTitle: string
}

type NotifyDestinationFieldProps = {
  value: NotifyDestination[]
  onChange: (destinations: NotifyDestination[]) => void
  disabled?: boolean
  placeholder?: string
  hint?: ReactNode
  required?: boolean
}

function getDestinationLabel(option: DestinationOption): string {
  return option.label
}

function renderDestination(option: DestinationOption) {
  return <Combobox.Item key={notifyDestinationKey(option)} value={option}>{option.label}</Combobox.Item>
}

/**
 * Flattens registered groups into one option per deliverable destination:
 * the group's main chat, plus each of its open forum topics.
 *
 * Inactive groups are excluded — the dispatcher refuses to send to them, so
 * offering them would promise a delivery that never happens. Closed topics
 * are excluded for the same reason: Telegram rejects posts to them.
 */
export function NotifyDestinationField({ value, onChange, disabled = false, placeholder, hint, required = false }: NotifyDestinationFieldProps) {
  const { state, actions } = useNotifyDestinations(value, onChange)
  const { options, selected, status } = state
  const isLoading = status === "loading"
  const failed = status === "failed"

  // The combobox holds option objects (they carry the label); the form only
  // cares about the destination pair.
  const hasOptions = options.length > 0

  return (
    <FormField label="Send notification to" optional={!required} required={required}>
      <Combobox.Root
        multiple
        items={options}
        value={selected}
        onValueChange={actions.changeDestinations as never}
        itemToStringLabel={getDestinationLabel}
        isItemEqualToValue={sameNotifyDestination}
        disabled={disabled || !hasOptions}
      >
        <Combobox.ChipsField
          chipLabel={getDestinationLabel}
          chipKey={notifyDestinationKey}
          placeholder={
            isLoading
              ? "Loading destinations…"
              : hasOptions
                ? placeholder ?? "Use notification settings"
                : "No Telegram groups registered"
          }
        />
        <Combobox.Content empty="No matching group or topic" searchPlaceholder="Search groups and topics">
          {renderDestination}
        </Combobox.Content>
      </Combobox.Root>

      {failed ? (
        <Paragraph.xs className="text-error">
          {hint ?? "Couldn't load your Telegram groups. The notification will follow your notification settings."}
        </Paragraph.xs>
      ) : (
        <Paragraph.xs className="text-quaternary">
          {hint ?? (selected.length > 0
            ? "Sent only to the destinations above, instead of the ones in your notification settings."
            : "Leave empty to follow your notification settings.")}
        </Paragraph.xs>
      )}
    </FormField>
  )
}
