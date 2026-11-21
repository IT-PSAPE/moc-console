import type { ComponentProps } from "react"
import { Select } from "./select"

export type SelectFieldItem<Value extends string> = { label: string; value: Value; description?: string | null; disabled?: boolean }

type SelectFieldProps<Value extends string> = Pick<ComponentProps<typeof Select.Trigger>, 'id' | 'className' | 'placeholder' | 'aria-describedby' | 'aria-invalid' | 'aria-required'> & {
  items: SelectFieldItem<Value>[]
  label: string
  name: string
  disabled?: boolean
  value: Value
  onValueChange: (value: Value) => void
}

export function SelectField<Value extends string>({ items, label, name, disabled, value, onValueChange, ...triggerProps }: SelectFieldProps<Value>) {
  function handleChange(nextValue: Value | null) {
    if (nextValue !== null) onValueChange(nextValue)
  }

  function renderItem(item: SelectFieldItem<Value>) {
    return <Select.Item key={item.value} value={item.value} description={item.description} disabled={item.disabled}>{item.label}</Select.Item>
  }

  return (
    <Select.Root name={name} items={items} disabled={disabled} value={value} onValueChange={handleChange}>
      <Select.Trigger aria-label={label} {...triggerProps} />
      <Select.Content>{items.map(renderItem)}</Select.Content>
    </Select.Root>
  )
}
