import { Button } from "@moc/ui/components/controls/button";
import { Dropdown } from "@moc/ui/components/overlays/dropdown";
import { FolderPlus, Plus, PlusSquare } from "@moc/ui/icons";
import type { ReactElement } from "react";

type ChecklistAddMenuProps = { onAddItem: () => void; onAddSection: () => void; children?: ReactElement };

export function ChecklistAddMenu({ onAddItem, onAddSection, children }: ChecklistAddMenuProps) {
  return (
    <Dropdown placement="bottom">
      <Dropdown.Trigger>
        {children ?? <Button.Icon aria-label="Add checklist content" variant="ghost" size="sm" icon={<Plus />} />}
      </Dropdown.Trigger>
      <Dropdown.Panel>
        <Dropdown.Item onSelect={onAddItem}><PlusSquare className="size-4" />Item</Dropdown.Item>
        <Dropdown.Item onSelect={onAddSection}><FolderPlus className="size-4" />Section</Dropdown.Item>
      </Dropdown.Panel>
    </Dropdown>
  );
}
