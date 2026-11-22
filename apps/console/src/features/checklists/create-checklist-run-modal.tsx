import { Modal } from '@moc/ui/components/overlays/modal'
import { Button } from '@moc/ui/components/controls/button'
import { Input } from '@moc/ui/components/form/input'
import { FormField } from '@moc/ui/components/form/form-field'
import { Label } from '@moc/ui/components/display/text'
import { Alert } from '@moc/ui/components/feedback/alert'
import type { Checklist } from '@moc/types/checklists'
import { useCreateChecklistRun, type ChecklistRunSubmit } from './use-create-checklist-run'

type Props = {
    initialName?: string
    open: boolean
    onOpenChange: (open: boolean) => void
    template: Checklist | null
    onSubmit: (input: ChecklistRunSubmit, isCurrent: () => boolean) => Promise<void> | void
}

export function CreateChecklistRunModal({ open, onOpenChange, template, onSubmit, initialName }: Props) {
    const { state, actions, meta } = useCreateChecklistRun({ open, onOpenChange, onSubmit, template, initialName })

    return (
        <Modal open={open} onOpenChange={actions.changeOpen}>
            <Modal.Portal>
                <Modal.Backdrop />
                <Modal.Positioner>
                    <Modal.FullScreenPanel className="w-full max-w-lg landscape:max-w-none">
                        <Modal.Header>
                            <Label.md>{meta.title}</Label.md>
                        </Modal.Header>
                        <Modal.Form onSubmit={actions.submit}>
                        <Modal.Content>
                            <FormField label="Name" htmlFor="checklist-run-name" required>
                                <Input id="checklist-run-name" aria-label="Checklist name" name="checklist-name" autoComplete="off" placeholder="Checklist name" value={state.name} onChange={actions.changeName} disabled={state.isSubmitting} />
                                {state.nameError ? <FormField.Error>{state.nameError}</FormField.Error> : null}
                            </FormField>
                            <FormField label="Description" htmlFor="checklist-run-description" optional>
                                <Input id="checklist-run-description" aria-label="Checklist description" name="checklist-description" autoComplete="off" placeholder="Brief description" value={state.description} onChange={actions.changeDescription} disabled={state.isSubmitting} />
                            </FormField>
                        </Modal.Content>
                        <Modal.Footer feedback={state.error && <Alert title={state.error.title} description={state.error.description} variant="error" action={state.error.reviewHref ? <Button.Link variant="secondary" render={<a href={state.error.reviewHref} target="_blank" rel="noreferrer" />}>Review saved checklist</Button.Link> : undefined} />}>
                            <Modal.Close>
                                <Button variant="secondary">Cancel</Button>
                            </Modal.Close>
                            <Button type="submit" disabled={!state.canSubmit}>
                                {state.isSubmitting ? 'Creating…' : 'Create'}
                            </Button>
                        </Modal.Footer>
                        </Modal.Form>
                    </Modal.FullScreenPanel>
                </Modal.Positioner>
            </Modal.Portal>
        </Modal>
    )
}
