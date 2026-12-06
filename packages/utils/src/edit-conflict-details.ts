import type { EditFieldGroup } from './reconcile-edit'

export type EditConflictDetail = { id: string; label: string; mine: string; latest: string }
export type EditConflictFields<Data> = Partial<Record<keyof Data, { label: string; format?: (data: Data) => string }>>

function formatValue(value: unknown): string {
  if (value == null) return ''
  if (Array.isArray(value)) return value.join(', ')
  return String(value)
}

export function getEditConflictDetails<Data extends object>(conflicts: readonly EditFieldGroup<Data>[], draft: Data, latest: Data, fields: EditConflictFields<Data>): EditConflictDetail[] {
  return conflicts.map(([field]) => {
    const presentation = fields[field]
    const format = presentation?.format
    return {
      id: String(field),
      label: presentation?.label ?? String(field),
      mine: (format ? format(draft) : formatValue(draft[field])) || 'Empty',
      latest: (format ? format(latest) : formatValue(latest[field])) || 'Empty',
    }
  })
}
