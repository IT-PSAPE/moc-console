import { canonicalJson } from './json-value'

export type EditFieldGroup<Data> = readonly (keyof Data)[]
export type EditConflictChoice = 'mine' | 'latest'

function fieldsEqual<Data extends object>(left: Data, right: Data, fields: EditFieldGroup<Data>): boolean {
  return fields.every(field => Object.is(left[field], right[field]) || canonicalJson(left[field]) === canonicalJson(right[field]))
}

function fieldGroups<Data extends object>(original: Data, draft: Data, groups: readonly EditFieldGroup<Data>[]): readonly EditFieldGroup<Data>[] {
  const grouped = new Set(groups.flat())
  const fields = new Set([...Object.keys(original), ...Object.keys(draft)] as (keyof Data)[])
  return [...groups, ...Array.from(fields).filter(field => !grouped.has(field)).map(field => [field])]
}

function copyFields<Data extends object>(target: Data, source: Data, fields: EditFieldGroup<Data>): void {
  for (const field of fields) {
    if (Object.hasOwn(source, field)) target[field] = source[field]
    else delete target[field]
  }
}

function applyEditFields<Data extends object>(draft: Data, source: Data, fields: EditFieldGroup<Data>): Data {
  const next = { ...draft }
  copyFields(next, source, fields)
  return next
}

/** Keep changes typed after submission without treating the save response as a competing edit. */
export function reapplyNewerEdits<Data extends object>(submitted: Data, draft: Data, saved: Data, groups: readonly EditFieldGroup<Data>[] = []): Data {
  const next = { ...saved }
  for (const fields of fieldGroups(submitted, draft, groups)) {
    if (!fieldsEqual(submitted, draft, fields)) copyFields(next, draft, fields)
  }
  return next
}

/** Rebase onto the latest revision. A related field group is one unit of intent. */
export function reconcileEdit<Data extends object>(original: Data, draft: Data, latest: Data, groups: readonly EditFieldGroup<Data>[] = []): { draft: Data; conflicts: readonly EditFieldGroup<Data>[] } {
  const next = { ...latest }
  const conflicts: EditFieldGroup<Data>[] = []
  for (const fields of fieldGroups(original, draft, groups)) {
    if (fieldsEqual(original, draft, fields) || fieldsEqual(draft, latest, fields)) continue
    copyFields(next, draft, fields)
    if (!fieldsEqual(original, latest, fields)) conflicts.push(fields)
  }
  return { draft: next, conflicts }
}

export function resolveEditConflict<Data extends object>(draft: Data, latest: Data, conflicts: readonly EditFieldGroup<Data>[], id: string, choice: EditConflictChoice): { draft: Data; conflicts: readonly EditFieldGroup<Data>[] } {
  const fields = conflicts.find(group => String(group[0]) === id)
  if (!fields) return { draft, conflicts }
  return { draft: choice === 'latest' ? applyEditFields(draft, latest, fields) : draft, conflicts: conflicts.filter(group => group !== fields) }
}
