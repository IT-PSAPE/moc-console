import { Modal } from '@moc/ui/components/overlays/modal'
import { Button } from '@moc/ui/components/controls/button'
import { Input } from '@moc/ui/components/form/input'
import { FormField } from '@moc/ui/components/form/form-field'
import { Label } from '@moc/ui/components/display/text'
import { Alert } from '@moc/ui/components/feedback/alert'
import { useCreateChecklistForm } from './use-create-checklist-form'

type CreateChecklistModalProps = {
    open: boolean
    onOpenChange: (open: boolean) => void
    onCreate: (checklist: { name: string; description: string }, attemptId?: string) => Promise<void>
}

export function CreateChecklistModal({ open, onOpenChange, onCreate }: CreateChecklistModalProps) {
    const { state, actions } = useCreateChecklistForm(open, onOpenChange, onCreate)

    return (
        <Modal open={open} onOpenChange={actions.changeOpen}>
            <Modal.Portal>
                <Modal.Backdrop />
                <Modal.Positioner>
                    <Modal.FullScreenPanel className="w-full max-w-lg landscape:max-w-none">
                        <Modal.Header>
                            <Label.md>New checklist</Label.md>
                        </Modal.Header>
                        <Modal.Form onSubmit={actions.submit}>
                        <Modal.Content>
                            <FormField label="Name" required>
                                <Input
                                    aria-label="Checklist name"
                                    name="checklist-name"
                                    autoComplete="off"
                                    placeholder="Checklist name"
                                    value={state.form.name}
                                    disabled={state.isSubmitting}
                                    onChange={actions.changeName}
                                />
                                {state.nameError ? <FormField.Error>{state.nameError}</FormField.Error> : null}
                            </FormField>
                            <FormField label="Description" optional>
                                <Input
                                    aria-label="Checklist description"
                                    name="checklist-description"
                                    autoComplete="off"
                                    placeholder="Brief description"
                                    value={state.form.description}
                                    disabled={state.isSubmitting}
                                    onChange={actions.changeDescription}
                                />
                            </FormField>
                        </Modal.Content>
                        <Modal.Footer feedback={state.error && <Alert title={state.error.title} description={state.error.description} variant="error" action={state.error.reviewHref && <Button.Link variant="secondary" size="sm" render={<a href={state.error.reviewHref} target="_blank" rel="noopener noreferrer" />}>Review saved item</Button.Link>} />}>
                            <Modal.Close>
                                <Button variant="secondary">Cancel</Button>
                            </Modal.Close>
                            <Button type="submit" disabled={!state.canSubmit}>{state.isSubmitting ? 'Creating…' : 'Create'}</Button>
                        </Modal.Footer>
                        </Modal.Form>
                    </Modal.FullScreenPanel>
                </Modal.Positioner>
            </Modal.Portal>
        </Modal>
    )
}
