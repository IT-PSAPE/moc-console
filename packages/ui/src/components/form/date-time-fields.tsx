import { useId } from "react";
import { cn } from "@moc/utils/cn";
import { Paragraph } from "@moc/ui/components/display/text";
import { FormLabel } from "./form-label";
import { Input } from "./input";
import { useDateTimeFields, type DateTimeFieldsDraftValue } from "../../hooks/use-date-time-fields";
export type { DateTimeFieldsDraftValue } from "../../hooks/use-date-time-fields";

type DateTimeFieldsProps = {
    value: string
    onChange?: (value: string) => void
    draftValue?: DateTimeFieldsDraftValue
    onDraftChange?: (value: DateTimeFieldsDraftValue) => void
    label?: string
    ariaLabel?: string
    name?: string
    dateLabel?: string
    timeLabel?: string
    required?: boolean
    optional?: boolean
    disabled?: boolean
    helperText?: string
    errorText?: string
    incompleteText?: string
    style?: "outline" | "ghost"
    fieldLabels?: "visible" | "hidden"
    className?: string
    fieldsClassName?: string
}

export function DateTimeFields({ value, onChange, draftValue, onDraftChange, label, ariaLabel, name, dateLabel = "Date", timeLabel = "Time", required, optional, disabled, helperText, errorText, incompleteText, style = "outline", fieldLabels = "visible", className, fieldsClassName }: DateTimeFieldsProps) {
    const { state: { date, time, isIncomplete }, actions: { handleDateChange, handleTimeChange } } = useDateTimeFields(value, onChange, draftValue, onDraftChange);
    const resolvedIncompleteText = incompleteText ?? (required ? "Date and time are both required." : "Choose both date and time, or clear both.");
    const accessibleLabel = ariaLabel ?? label;
    const fieldLabelClassName = fieldLabels === "hidden" ? "sr-only" : undefined;
    const generatedId = useId();
    const fieldIdBase = name ?? generatedId;
    const dateId = `${fieldIdBase}-date`;
    const timeId = `${fieldIdBase}-time`;
    const feedbackId = `${fieldIdBase}-feedback`;
    const feedbackText = errorText ?? (isIncomplete ? resolvedIncompleteText : helperText);
    const hasError = Boolean(errorText || isIncomplete);

    return (
        <div role="group" aria-label={accessibleLabel} className={cn("flex w-full min-w-0 flex-col gap-1.5", style === "ghost" && "w-fit max-w-full landscape:w-full", className)}>
            {label && <FormLabel label={label} htmlFor={dateId} required={required} optional={optional} />}
            <div className={cn("grid min-w-0 grid-cols-2 portrait:grid-cols-1 gap-5", style === "ghost" && "grid-cols-[10rem_6.5rem] gap-4 landscape:grid-cols-[minmax(0,1fr)_6.5rem] landscape:gap-2 portrait:grid-cols-1 portrait:gap-1", fieldsClassName)}>
                <div className="flex min-w-0 flex-col gap-1.5">
                    <FormLabel label={dateLabel} htmlFor={dateId} className={fieldLabelClassName} />
                    <Input id={dateId} aria-label={accessibleLabel ? `${accessibleLabel} date` : dateLabel} aria-describedby={feedbackText ? feedbackId : undefined} aria-invalid={hasError || undefined} name={name ? `${name}-date` : undefined} type="date" value={date} onChange={handleDateChange} required={required} disabled={disabled} style={style} />
                </div>
                <div className="flex min-w-0 flex-col gap-1.5">
                    <FormLabel label={timeLabel} htmlFor={timeId} className={fieldLabelClassName} />
                    <Input id={timeId} aria-label={accessibleLabel ? `${accessibleLabel} time` : timeLabel} aria-describedby={feedbackText ? feedbackId : undefined} aria-invalid={hasError || undefined} name={name ? `${name}-time` : undefined} type="time" value={time} onChange={handleTimeChange} required={required} disabled={disabled} style={style} />
                </div>
            </div>
            {feedbackText && <Paragraph.xs id={feedbackId} role={hasError ? "alert" : undefined} aria-live="polite" className={hasError ? "text-error" : "text-tertiary"}>{feedbackText}</Paragraph.xs>}
        </div>
    );
}
