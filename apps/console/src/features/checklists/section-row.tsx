import type { ComponentType } from "react";
import type { ChecklistItem, ChecklistSection } from "@moc/types/checklists";
import { CaretRight, DotsThree } from "@moc/ui/icons";
import { Button } from "@moc/ui/components/controls/button";
import { Accordion } from "@moc/ui/components/display/accordion";
import { Dropdown } from "@moc/ui/components/overlays/dropdown";
import { ConfirmationDialog } from "@moc/ui/components/overlays/confirmation-dialog";
import { cn } from "@moc/utils/cn";
import { ChecklistItemRows } from "./checklist-item-rows";
import { DroppableZone } from "./droppable-zone";
import { InlineItemInput } from "./inline-item-input";
import { InlineSectionInput } from "./inline-section-input";
import { useChecklistPermissions } from "./use-checklist-permissions";
import { useChecklistRowDrag } from "./use-checklist-row-drag";
import { useChecklistSection } from "./use-checklist-section";

type SectionRowProps = {
  section: ChecklistSection;
  onToggle: (id: string) => void;
  onAddItem: (sectionId: string, label: string) => void;
  onRenameItem: (id: string, label: string) => void;
  onDeleteItem: (id: string) => void;
  onRenameSection: (sectionId: string, name: string) => void;
  onDeleteSection: (sectionId: string) => void;
  activeItemId: string | null;
  overItemId: string | null;
  isAddingItem: boolean;
  onRequestAddItem: (sectionId: string) => void;
  onDismissAdd: () => void;
  itemSlot?: ComponentType<{ item: ChecklistItem }>;
};

export function SectionRow({ section, onToggle, onAddItem, onRenameItem, onDeleteItem, onRenameSection, onDeleteSection, activeItemId, overItemId, isAddingItem, onRequestAddItem, onDismissAdd, itemSlot }: SectionRowProps) {
  const { ref, bindings, isDragging, isOver } = useChecklistRowDrag(`section:${section.id}`, `section-target:${section.id}`);
  const { state, actions, meta } = useChecklistSection(section, activeItemId);
  const { canCreate, canDelete } = useChecklistPermissions();
  function renameSection(name: string): void { onRenameSection(section.id, name); }
  function requestAdd(): void { onRequestAddItem(section.id); }
  function deleteSection(): void { onDeleteSection(section.id); }
  function addItem(label: string): void { onAddItem(section.id, label); }

  return (
    <>
      <Accordion.Item value={section.id} className={cn("border-b border-secondary py-1", isDragging && "opacity-30")}>
        <div ref={ref} {...bindings} className={cn("group/section flex min-w-0 items-center gap-2 rounded-sm hover:bg-secondary", isOver && !isDragging && "ring-1 ring-inset ring-border-brand")}>
          <div className="min-w-0 flex-1">
            {state.renaming ? (
              <InlineSectionInput initialValue={section.name} onSubmit={renameSection} onDismiss={actions.finishRename} />
            ) : (
              <Accordion.Trigger aria-label={`Toggle section ${section.name}`} aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown" className="flex min-h-control cursor-grab select-none items-center gap-2 rounded-sm landscape:min-h-control-lg">
                <CaretRight aria-hidden="true" className="size-4 shrink-0 text-tertiary transition-transform group-data-[panel-open]:rotate-90" />
                <span className="min-w-0 flex-1 whitespace-normal [overflow-wrap:anywhere]">{section.name}</span>
                <span className="paragraph-xs shrink-0 text-tertiary">{meta.checkedCount}/{section.items.length}</span>
              </Accordion.Trigger>
            )}
          </div>
          <div data-checklist-action className="shrink-0">
            <Dropdown placement="bottom-end">
              <Dropdown.Trigger>
                <Button.Icon aria-label={`Section actions for ${section.name}`} variant="ghost" size="sm" icon={<DotsThree />} className="text-tertiary" />
              </Dropdown.Trigger>
              <Dropdown.Panel>
                {canCreate && <Dropdown.Item onSelect={requestAdd}>Add item</Dropdown.Item>}
                <Dropdown.Item onSelect={actions.startRename}>Rename section</Dropdown.Item>
                {canDelete && <Dropdown.Item onSelect={actions.requestDelete}>Delete section</Dropdown.Item>}
              </Dropdown.Panel>
            </Dropdown>
          </div>
        </div>
        <Accordion.Content>
          <DroppableZone id={`container:${section.id}`} className="flex flex-col">
            <ChecklistItemRows items={section.items} activeId={activeItemId} overId={overItemId} activeIndex={meta.activeIndex} onToggle={onToggle} onRename={onRenameItem} onDelete={onDeleteItem} itemSlot={itemSlot}>
              {isAddingItem && <InlineItemInput onSubmit={addItem} onDismiss={onDismissAdd} />}
            </ChecklistItemRows>
          </DroppableZone>
        </Accordion.Content>
      </Accordion.Item>
      <ConfirmationDialog
        open={state.deleteOpen}
        onOpenChange={actions.setDeleteOpen}
        title="Delete section?"
        description={`Items in “${section.name}” will be kept and moved to the top of this checklist.`}
        confirmLabel="Delete section"
        onConfirm={deleteSection}
      />
    </>
  );
}
