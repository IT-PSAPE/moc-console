import { useState, type ChangeEvent } from 'react';
import { isDateOnly } from '@moc/utils/date-format';

export type DateTimeFieldsDraftValue = { date: string; time: string };
type DateTimeParts = DateTimeFieldsDraftValue;
type DateTimeFieldsResult = {
    state: DateTimeParts & { isIncomplete: boolean };
    actions: {
        handleDateChange: (event: ChangeEvent<HTMLInputElement>) => void;
        handleTimeChange: (event: ChangeEvent<HTMLInputElement>) => void;
    };
};

function splitDateTime(value: string): DateTimeParts {
    const [date = '', time = ''] = value.split('T');
    return { date, time: time.slice(0, 5) };
}

export function combineDateTime(date: string, time: string): string {
    return date && time ? `${date}T${time}` : '';
}

export function useDateTimeFields(value: string, onChange?: (value: string) => void, draftValue?: DateTimeFieldsDraftValue, onDraftChange?: (value: DateTimeFieldsDraftValue) => void): DateTimeFieldsResult {
    const [fields, setFields] = useState(() => ({ ...splitDateTime(value), value }));

    // An incomplete local edit emits an empty value. Its parent echo must
    // not clear the other field; only an external value replaces the draft.
    if (value !== fields.value) {
        setFields({ ...splitDateTime(value), value });
    }
    const parts = draftValue ?? fields;

    function changeParts(nextParts: DateTimeParts): void {
        const nextValue = combineDateTime(nextParts.date, nextParts.time);
        setFields({ ...nextParts, value: nextValue });
        onDraftChange?.(nextParts);
        onChange?.(nextValue);
    }

    function handleDateChange(event: ChangeEvent<HTMLInputElement>): void {
        const date = event.currentTarget.value;
        changeParts({ date, time: parts.time });
    }

    function handleTimeChange(event: ChangeEvent<HTMLInputElement>): void {
        const time = event.currentTarget.value;
        changeParts({ date: parts.date, time });
    }

    const unchangedDateOnly = parts.date === value && !parts.time && isDateOnly(value);
    return {
        state: { date: parts.date, time: parts.time, isIncomplete: !unchangedDateOnly && Boolean(parts.date) !== Boolean(parts.time) },
        actions: { handleDateChange, handleTimeChange },
    };
}
