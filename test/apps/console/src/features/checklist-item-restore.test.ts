import { expect, test } from 'vitest'
import type { Checklist } from '@moc/types/checklists'
import { findItemPosition, removeItemFrom, restoreItemAt } from '../../../../../apps/console/src/features/checklists/checklist-helpers'

const checklist: Checklist = {
  id: 'run', kind: 'instance', name: 'Run', description: '', createdAt: 'c', updatedAt: 'u',
  items: [{ id: 'a', label: 'A', checked: false }, { id: 'b', label: 'B', checked: true }],
  sections: [{ id: 's1', name: 'Before', items: [{ id: 'c', label: 'C', checked: false }, { id: 'd', label: 'D', checked: false }] }],
}
const ids = (list: Checklist['items']) => list.map(item => item.id)

test('finds an item in the top list or in a section', () => {
  expect(findItemPosition(checklist, 'b')).toEqual({ containerId: 'top', index: 1 })
  expect(findItemPosition(checklist, 'd')).toEqual({ containerId: 's1', index: 1 })
  expect(findItemPosition(checklist, 'missing')).toBeNull()
})

test('undo puts a deleted item back at its original position', () => {
  const removed = removeItemFrom(checklist, 'a')
  expect(ids(restoreItemAt(removed, 'top', checklist.items[0], 0).items)).toEqual(['a', 'b'])
  const sectionRemoved = removeItemFrom(checklist, 'c')
  expect(ids(restoreItemAt(sectionRemoved, 's1', checklist.sections[0].items[0], 0).sections[0].items)).toEqual(['c', 'd'])
})

test('undo falls back to the top when the section is gone and never duplicates an item', () => {
  const noSections = { ...removeItemFrom(checklist, 'c'), sections: [] }
  const restored = restoreItemAt(noSections, 's1', checklist.sections[0].items[0], 0)
  expect(ids(restored.items)).toEqual(['c', 'a', 'b'])
  expect(restoreItemAt(restored, 'top', checklist.sections[0].items[0], 0)).toBe(restored)
})

test('an out-of-range index is clamped to the end', () => {
  const removed = removeItemFrom(checklist, 'a')
  expect(ids(restoreItemAt(removed, 'top', checklist.items[0], 99).items)).toEqual(['b', 'a'])
})
