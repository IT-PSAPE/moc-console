export class EditableConflictError<T extends { id: string }> extends Error {
  readonly latest: T

  constructor(message: string, latest: T) {
    super(message)
    this.name = "EditableConflictError"
    this.latest = latest
  }
}

export function editableFieldsMatch<T extends object>(submitted: T, latest: T, readonlyFields: readonly (keyof T)[]): boolean {
  return (Object.keys(submitted) as (keyof T)[]).every(field => readonlyFields.includes(field) || Object.is(submitted[field], latest[field]))
}
