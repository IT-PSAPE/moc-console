import { renderToStaticMarkup } from 'react-dom/server'
import { DndContext } from '@dnd-kit/core'
import { beforeEach, expect, test, vi } from 'vitest'
import { Accordion } from '@moc/ui/components/display/accordion'
import { OverlayProvider } from '@moc/ui/components/overlays/overlay-provider'
import { SectionRow } from '../../../../../apps/console/src/features/checklists/section-row'
import { ChecklistEditorContent } from '../../../../../apps/console/src/features/checklists/checklist-editor-content'

const role = vi.hoisted(() => ({ can_create: true, can_read: true, can_update: true, can_delete: true }))
vi.mock('../../../../../apps/console/src/lib/workspace-context', () => ({ useWorkspace: () => ({ role }) }))
vi.mock('../../../../../apps/console/src/features/checklists/checklists-provider', () => ({ useChecklists: () => ({ state: { checklistSaveErrors: {} }, actions: {} }) }))
beforeEach(() => { role.can_create = true; role.can_update = true; role.can_delete = true })

test('the whole section label toggles the accordion and its actions have a separate menu', () => {
  const markup = renderToStaticMarkup(
    <OverlayProvider><DndContext>
      <Accordion type="multiple" defaultValue={['section-1']}>
        <SectionRow
          section={{ id: 'section-1', name: 'Lighting', items: [] }}
          onToggle={vi.fn()}
          onAddItem={vi.fn()}
          onRenameItem={vi.fn()}
          onDeleteItem={vi.fn()}
          onRenameSection={vi.fn()}
          onDeleteSection={vi.fn()}
          activeItemId={null}
          overItemId={null}
          isAddingItem={false}
          onRequestAddItem={vi.fn()}
          onDismissAdd={vi.fn()}
        />
      </Accordion>
    </DndContext></OverlayProvider>,
  )

  expect(markup).toContain('aria-label="Toggle section Lighting"')
  expect(markup).toMatch(/aria-label="Toggle section Lighting"[^>]*>[^]*?Lighting[^]*?<\/button>/)
  expect(markup).not.toContain('Reorder section')
  expect(markup).toContain('aria-expanded="true"')
  expect(markup).toContain('aria-label="Section actions for Lighting"')

  let buttonDepth = 0
  for (const match of markup.matchAll(/<\/?button\b[^>]*>/g)) {
    buttonDepth += match[0].startsWith('</') ? -1 : 1
    expect(buttonDepth, 'interactive controls must not be nested inside a button').toBeLessThanOrEqual(1)
  }
  expect(buttonDepth).toBe(0)
})

test('a viewer sees readable template tasks without completion, rename, reorder, add, or delete controls', () => {
  role.can_create = false; role.can_update = false; role.can_delete = false
  const markup = renderToStaticMarkup(<ChecklistEditorContent
    checklist={{ id: 'template-1', kind: 'template', name: 'Production checks', description: '', items: [], sections: [{ id: 'section-1', name: 'Lighting', items: [{ id: 'task-1', label: 'Confirm the stage lighting is ready', checked: false }] }], createdAt: 'created', updatedAt: 'updated' }}
    onUpdate={vi.fn()}
    addRequest={null}
    onAddRequestDismiss={vi.fn()}
  />)
  expect(markup).toContain('Lighting')
  expect(markup).toContain('Confirm the stage lighting is ready')
  expect(markup).toContain('Incomplete')
  expect(markup).not.toContain('<button')
  expect(markup).not.toContain('role="checkbox"')
  expect(markup).not.toContain('type="checkbox"')
})
