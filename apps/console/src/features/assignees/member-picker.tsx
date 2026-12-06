import { Label } from "@moc/ui/components/display/text";
import { Popover } from "@moc/ui/components/overlays/popover";
import { Modal } from "@moc/ui/components/overlays/modal";
import { useIsLandscape } from "@moc/ui/hooks/use-is-landscape";
import { type ResolvedAssignee } from "@/data/fetch-assignees";
import type { ReactElement } from "react";
import { MemberPickerPanel } from "./member-picker-panel";

type MemberPickerProps = {
    assignees: ResolvedAssignee[];
    isPending?: boolean;
    onAdd?: (userId: string) => void;
    onRemove?: (userId: string) => void;
    children: ReactElement;
    placement?: 'bottom' | 'bottom-start' | 'bottom-end' | 'top' | 'top-start' | 'top-end';
};

export function MemberPicker({ assignees, isPending, onAdd, onRemove, children, placement = 'bottom-end' }: MemberPickerProps) {
    const isLandscape = useIsLandscape();

    if (isLandscape) {
        return (
            <Modal>
                <Modal.Trigger>{children}</Modal.Trigger>
                <Modal.Portal>
                    <Modal.Backdrop />
                    <Modal.Positioner>
                        <Modal.Panel>
                            <Modal.Header>
                                <Label.md>{onAdd ? "Assign member" : "Assigned members"}</Label.md>
                            </Modal.Header>
                            <Modal.Content className="p-0">
                                <MemberPickerPanel assignees={assignees} isPending={isPending} onAdd={onAdd} onRemove={onRemove} />
                            </Modal.Content>
                        </Modal.Panel>
                    </Modal.Positioner>
                </Modal.Portal>
            </Modal>
        );
    }

    return (
        <Popover placement={placement}>
            <Popover.Trigger>{children}</Popover.Trigger>
            <Popover.Panel className="w-72">
                <MemberPickerPanel assignees={assignees} isPending={isPending} onAdd={onAdd} onRemove={onRemove} />
            </Popover.Panel>
        </Popover>
    );
}
