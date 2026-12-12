import { expect, test } from 'vitest'
import type { Checklist } from '@moc/types/checklists'
import { moveChecklistContent } from '../../../../../apps/console/src/features/checklists/checklist-movement'

const first = { id: 'a', label: 'A', checked: false }
const second = { id: 'b', label: 'B', checked: false }
const checklist: Checklist = {
  id: 'checklist', kind: 'instance', name: 'List', description: '', items: [first],
  sections: [{ id: 'one', name: 'One', items: [second] }, { id: 'two', name: 'Two', items: [] }],
  createdAt: '', updatedAt: '',
}

test('moves an item across sections when dropped on a section header', () => {
  const moved = moveChecklistContent(checklist, 'item:a', 'section-target:two')
  expect(moved.items).toEqual([])
  expect(moved.sections[1].items).toEqual([first])
})

test('reorders sections', () => {
  const moved = moveChecklistContent(checklist, 'section:one', 'section-target:two')
  expect(moved.sections.map(section => section.id)).toEqual(['two', 'one'])
})

test('moves an item to the end of its current section when dropped on its section target', () => {
  const extended = { ...checklist, sections: [{ ...checklist.sections[0], items: [first, second] }, checklist.sections[1]], items: [] }
  const moved = moveChecklistContent(extended, 'item:a', 'section-target:one')
  expect(moved.sections[0].items).toEqual([second, first])
})
