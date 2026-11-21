import { Warning as WarningTriangle } from '@phosphor-icons/react'
import { Button } from "../controls/button"
import { Label, Paragraph } from "../display/text"
import { Modal } from "./modal"
import { Alert } from "../feedback/alert"
import type { ReactNode } from "react"

type UnsavedChangesDialogProps = {
    open: boolean
    onSave?: () => void
    onDiscard: () => void
    onCancel: () => void
    isSaving?: boolean
    message?: string
    error?: { title: string; description: string } | null
    feedback?: ReactNode
}

const defaultMessage = "You have unsaved changes. Would you like to save them before closing?"
const readOnlyMessage = "Your editing access has changed. Discard your unsaved changes to continue, or cancel to keep them here."

export function UnsavedChangesDialog({ open, onSave, onDiscard, onCancel, isSaving = false, message, error, feedback }: UnsavedChangesDialogProps) {
    function handleOpenChange(nextOpen: boolean) {
        if (!nextOpen) onCancel()
    }

    return (
        <Modal open={open} onOpenChange={handleOpenChange} closeOnBackdropClick={false}>
            <Modal.Portal>
                <Modal.Backdrop />
                <Modal.Positioner>
                    <Modal.Panel>
                        <Modal.Header><Label.md>Unsaved changes</Label.md></Modal.Header>
                        <Modal.Content className="flex-row items-start">
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-warning text-warning">
                                <WarningTriangle className="size-5" aria-hidden="true" />
                            </span>
                            <Paragraph.sm className="text-tertiary">{message ?? (onSave ? defaultMessage : readOnlyMessage)}</Paragraph.sm>
                        </Modal.Content>
                        <Modal.Footer feedback={feedback ?? (error && <Alert {...error} variant="error" />)}>
                            <Button variant="danger-secondary" onClick={onDiscard} disabled={isSaving} className="mr-auto">Discard</Button>
                            <Button variant="secondary" onClick={onCancel}>Cancel</Button>
                            {onSave && (
                                <Button onClick={onSave} disabled={isSaving} focusableWhenDisabled={isSaving} aria-busy={isSaving || undefined}>
                                    {isSaving ? "Saving…" : "Save changes"}
                                </Button>
                            )}
                        </Modal.Footer>
                    </Modal.Panel>
                </Modal.Positioner>
            </Modal.Portal>
        </Modal>
    )
}
