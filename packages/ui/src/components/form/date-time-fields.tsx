import { useId } from "react";
import { cn } from "@moc/utils/cn";
import { isDateOnly } from "@moc/utils/date-format";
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
    errorText?: string
    incompleteText?: string
    style?: "outline" | "ghost"
    fieldLabels?: "visible" | "hidden"
    className?: string
    fieldsClassName?: string
}

// Keep the native input's touch area at control size inside the two border edges.
const touchFieldClassName = "landscape:h-[calc(var(--spacing-control-lg)+2px)]!"

export function DateTimeFields({ value, onChange, draftValue, onDraftChange, label, ariaLabel, name, dateLabel, timeLabel, required, optional, disabled, errorText, incompleteText, style = "outline", fieldLabels = "visible", className, fieldsClassName }: DateTimeFieldsProps) {
    const { state: { date, time, isIncomplete }, actions: { handleDateChange, handleTimeChange } } = useDateTimeFields(value, onChange, draftValue, onDraftChange);
    const resolvedIncompleteText = incompleteText ?? (required ? "Date and time are both required." : "Choose both date and time, or clear both.");
    const accessibleLabel = ariaLabel ?? label;
    const dateName = dateLabel ?? (accessibleLabel ? `${accessibleLabel} date` : "Date");
    const timeName = timeLabel ?? (accessibleLabel ? `${accessibleLabel} time` : "Time");
    const fieldLabelClassName = fieldLabels === "hidden" ? "sr-only" : undefined;
    const generatedId = useId();
    const fieldIdBase = name ?? generatedId;
    const dateId = `${fieldIdBase}-date`;
    const timeId = `${fieldIdBase}-time`;
    const feedbackId = `${fieldIdBase}-feedback`;
    const feedbackText = errorText ?? (isIncomplete ? resolvedIncompleteText : undefined);
    const hasError = Boolean(errorText || isIncomplete);

    return (
        <div role="group" aria-label={accessibleLabel} className={cn("flex w-full min-w-0 flex-col gap-1.5", className)}>
            {label && <FormLabel label={label} htmlFor={dateId} required={required} optional={optional} disabled={disabled} />}
            <div className={cn("@container/date-time min-w-0", style === "ghost" && "max-w-72")}>
                <div className={cn("grid min-w-0 grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] gap-4 @max-[16rem]/date-time:grid-cols-1", style === "ghost" && "@max-[16rem]/date-time:gap-1", fieldsClassName)}>
                    <div className="flex min-w-0 flex-col gap-1.5">
                        <FormLabel label={dateLabel ?? "Date"} htmlFor={dateId} className={fieldLabelClassName} />
                        <Input id={dateId} aria-label={dateName} aria-describedby={feedbackText ? feedbackId : undefined} aria-invalid={hasError || undefined} name={name ? `${name}-date` : undefined} type="date" value={date} onChange={handleDateChange} required={required} disabled={disabled} style={style} className={touchFieldClassName} />
                    </div>
                    <div className="flex min-w-0 flex-col gap-1.5">
                        <FormLabel label={timeLabel ?? "Time"} htmlFor={timeId} className={fieldLabelClassName} />
                        <Input id={timeId} aria-label={timeName} aria-describedby={feedbackText ? feedbackId : undefined} aria-invalid={hasError || undefined} name={name ? `${name}-time` : undefined} type="time" value={time} onChange={handleTimeChange} required={required && (date !== value || !isDateOnly(value))} disabled={disabled} style={style} className={touchFieldClassName} />
                    </div>
                </div>
            </div>
            {feedbackText && <Paragraph.xs id={feedbackId} role={hasError ? "alert" : undefined} aria-live="polite" className={hasError ? "text-error" : "text-tertiary"}>{feedbackText}</Paragraph.xs>}
        </div>
    );
}
