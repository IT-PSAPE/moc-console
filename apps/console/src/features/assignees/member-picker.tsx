import { Label } from "@moc/ui/components/display/text";
import { Popover } from "@moc/ui/components/overlays/popover";
import { Modal } from "@moc/ui/components/overlays/modal";
import { useIsLandscape } from "@moc/ui/hooks/use-is-landscape";
import type { ComponentProps, ReactElement } from "react";
import { MemberPickerPanel } from "./member-picker-panel";

type MemberPickerProps = ComponentProps<typeof MemberPickerPanel> & {
    children: ReactElement;
    placement?: 'bottom' | 'bottom-start' | 'bottom-end' | 'top' | 'top-start' | 'top-end';
};

export function MemberPicker({ children, placement = 'bottom-end', ...props }: MemberPickerProps) {
    const isLandscape = useIsLandscape();
    const panel = <MemberPickerPanel {...props} />;

    if (isLandscape) {
        return (
            <Modal>
                <Modal.Trigger>{children}</Modal.Trigger>
                <Modal.Portal>
                    <Modal.Backdrop />
                    <Modal.Positioner>
                        <Modal.Panel>
                            <Modal.Header>
                                <Label.md>{props.assignedLabel ?? (props.onAdd ? "Assign member" : "Assigned members")}</Label.md>
                            </Modal.Header>
                            <Modal.Content className="p-0">
                                {panel}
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
                {panel}
            </Popover.Panel>
        </Popover>
    );
}
