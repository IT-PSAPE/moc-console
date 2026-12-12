import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";

/** Enter saves and, when `keepOpen`, stays for the next entry; Escape discards; leaving the field saves any text and ends. */
export function useInlineChecklistInput(onSubmit: (value: string) => void, onDismiss: () => void, keepOpen: boolean, initialValue = "") {
  const [value, setValue] = useState(initialValue);
  const inputRef = useRef<HTMLInputElement>(null);
  const dismissedRef = useRef(false);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  function dismiss() {
    dismissedRef.current = true;
    onDismiss();
  }

  function submit() {
    const trimmed = value.trim();
    if (!trimmed) {
      dismiss();
      return;
    }
    onSubmit(trimmed);
    if (keepOpen) setValue("");
    else dismiss();
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (event.nativeEvent.isComposing || (event.key !== "Enter" && event.key !== "Escape")) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === "Enter") submit();
    if (event.key === "Escape") dismiss();
  }

  function handleBlur() {
    if (dismissedRef.current) return;
    const trimmed = value.trim();
    if (trimmed) onSubmit(trimmed);
    dismiss();
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    setValue(event.target.value);
  }

  return { state: { value }, actions: { handleChange, handleKeyDown, handleBlur }, inputRef };
}
