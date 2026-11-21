import { EditableConflictError } from "./editable-conflict-error"

export function editableValueMatches(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right)
}

/** Keeps field intent separate from the record snapshot an editor opened. */
export function getEditableChanges<T extends object>(original: T, submitted: Partial<T>, fields: readonly (keyof T)[]): Partial<T> {
  const changes: Partial<T> = {}
  for (const field of fields) {
    if (field in submitted && !editableValueMatches(original[field], submitted[field])) changes[field] = submitted[field]
  }
  return changes
}

export function assertEditableChanges<T extends { id: string }>(original: T, changes: Partial<T>, latest: T): void {
  for (const field of Object.keys(changes) as (keyof T)[]) {
    if (!editableValueMatches(original[field], latest[field]) && !editableValueMatches(changes[field], latest[field])) {
      throw new EditableConflictError("This item changed after you opened it. Close and reopen the editor to review the latest version before saving.", latest)
    }
  }
}
