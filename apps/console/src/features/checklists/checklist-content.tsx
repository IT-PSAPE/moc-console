import type { ComponentType } from 'react'
import {
    DndContext,
    DragOverlay,
    closestCenter,
    pointerWithin,
    type Announcements,
    type CollisionDetection,
    type ScreenReaderInstructions,
} from '@dnd-kit/core'
import { Accordion } from '@moc/ui/components/display/accordion'
import type { Checklist, ChecklistItem, ChecklistSection } from '@moc/types/checklists'
import { cn } from '@moc/utils/cn'
import { CheckRowGhost } from './check-row-ghost'
import { ChecklistItemRows } from './checklist-item-rows'
import { DroppableZone } from './droppable-zone'
import { InlineItemInput } from './inline-item-input'
import { InlineSectionInput } from './inline-section-input'
import { SectionGhost } from './section-ghost'
import { SectionRow } from './section-row'
import type { ChecklistAddRequest, ChecklistUpdate } from './checklist-types'
import { useChecklistContent } from './use-checklist-content'

const screenReaderInstructions: ScreenReaderInstructions = {
    draggable: 'To move a checklist item or section, focus its name and press Alt with the up or down arrow.',
}

const announcements: Announcements = {
    onDragStart({ active }) {
        return `Picked up ${active.id.toString().startsWith('section:') ? 'checklist section' : 'checklist item'}.`
    },
    onDragOver({ over }) {
        if (!over) return 'The item is not over a valid drop target.'
        if (over.id.toString().startsWith('section-target:')) return 'Moving over a checklist section.'
        if (over.id.toString().startsWith('container:')) return 'Moving to a checklist item group.'
        return 'Moving over a checklist item.'
    },
    onDragEnd({ over }) {
        return over ? 'Item moved.' : 'Item was not moved.'
    },
    onDragCancel() {
        return 'Reordering cancelled.'
    },
}

const collisionDetection: CollisionDetection = (args) => {
    const activeId = String(args.active.id)
    const isSectionDrag = activeId.startsWith('section:')
    const droppableContainers = args.droppableContainers.filter(({ id }) => {
        const targetId = String(id)
        if (isSectionDrag) return targetId.startsWith('section-target:')
        return targetId.startsWith('item:') || targetId.startsWith('container:') || targetId.startsWith('section-target:')
    })
    const filteredArgs = { ...args, droppableContainers }
    if (!args.pointerCoordinates) return closestCenter(filteredArgs)
    const collisions = pointerWithin(filteredArgs)
    if (!collisions.length) return closestCenter(filteredArgs)
    const priority = (id: string) => id.startsWith('item:') || id.startsWith('section-target:') ? 0 : 1
    return collisions.sort((left, right) => priority(String(left.id)) - priority(String(right.id))).slice(0, 1)
}

// ─── Main checklist content ─────────────────────────────────────────

type ChecklistContentProps = {
    checklist: Checklist
    onUpdate: (update: ChecklistUpdate) => void
    /** Set externally to trigger an add-item or add-section input */
    addRequest?: ChecklistAddRequest
    /** Called when the inline input is dismissed */
    onAddRequestDismiss?: () => void
    className?: string
    /** Render extra UI inside each item row (e.g. assignee avatars). */
    itemSlot?: ComponentType<{ item: ChecklistItem }>
}

export function ChecklistContent({ checklist, onUpdate, addRequest = null, onAddRequestDismiss, className, itemSlot }: ChecklistContentProps) {
    const content = useChecklistContent(checklist, onUpdate, addRequest, onAddRequestDismiss)
    const { state, actions, meta } = content

    function renderSection(section: ChecklistSection) {
        return (
            <SectionRow
                key={section.id}
                section={section}
                onToggle={actions.toggle}
                onAddItem={actions.addSectionItem}
                onRenameItem={actions.renameItem}
                onDeleteItem={actions.deleteItem}
                onRenameSection={actions.renameSection}
                onDeleteSection={actions.deleteSection}
                activeItemId={state.activeId}
                overItemId={state.overId}
                isAddingItem={state.currentAdd?.type === 'item' && state.currentAdd.target === section.id}
                onRequestAddItem={actions.requestAddInSection}
                onDismissAdd={actions.dismissAdd}
                itemSlot={itemSlot}
            />
        )
    }

    return (
        <DndContext
            sensors={meta.sensors}
            collisionDetection={collisionDetection}
            accessibility={{ announcements, screenReaderInstructions }}
            onDragStart={actions.startDrag}
            onDragOver={actions.dragOver}
            onDragEnd={actions.endDrag}
            onDragCancel={actions.cancelDrag}
        >
            <div className={cn('flex flex-col', className)} onKeyDownCapture={actions.moveByKeyboard}>
                {/* Ungrouped items — always at the top */}
                <DroppableZone id="container:top" className={cn('flex flex-col', meta.hasSections && 'not-empty:border-b border-secondary not-empty:pb-1 empty:min-h-2')}>
                    <ChecklistItemRows items={checklist.items} activeId={state.activeId} overId={state.overId} activeIndex={meta.topActiveIndex} onToggle={actions.toggle} onRename={actions.renameItem} onDelete={actions.deleteItem} itemSlot={itemSlot}>
                        {state.currentAdd?.type === 'item' && state.currentAdd.target === 'top' && (
                            <InlineItemInput
                                onSubmit={actions.addTopItem}
                                onDismiss={actions.dismissAdd}
                            />
                        )}
                    </ChecklistItemRows>
                </DroppableZone>

                {/* Sections with accordion */}
                {meta.hasSections && (
                    <Accordion type="multiple" value={state.expandedSections} onValueChange={actions.setExpandedSections} data-main>
                        {checklist.sections.map(renderSection)}
                    </Accordion>
                )}

                {/* Add section input — only when triggered */}
                {state.currentAdd?.type === 'section' && (
                    <InlineSectionInput
                        onSubmit={actions.addSection}
                        onDismiss={actions.dismissAdd}
                    />
                )}
            </div>

            <DragOverlay>
                {meta.activeItem && <CheckRowGhost item={meta.activeItem} />}
                {meta.activeSection && <SectionGhost section={meta.activeSection} />}
            </DragOverlay>
        </DndContext>
    )
}
