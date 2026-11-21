import type { ChangeEvent } from "react"
import { DividedList } from "@moc/ui/components/display/divided-list"
import { Section } from "@moc/ui/components/display/section"
import { SettingsRow } from "@moc/ui/components/display/settings-row"
import { Paragraph } from "@moc/ui/components/display/text"
import { FormField } from "@moc/ui/components/form/form-field"
import { Input } from "@moc/ui/components/form/input"
import { SaveStatus } from "@moc/ui/components/feedback/save-status"
import { UnsavedChangesDialog } from "@moc/ui/components/overlays/unsaved-changes-dialog"
import { useUnsavedNavigationGuard } from "@/hooks/use-unsaved-navigation-guard"
import { blurOnEnter } from "./blur-on-enter"
import { useWorkspaceSettings } from "./use-workspace-settings"

export function GeneralSection() {
  const { state, actions, meta } = useWorkspaceSettings()
  const guard = useUnsavedNavigationGuard({ isDirty: meta.hasChanges || state.isSaving, save: actions.save, discard: actions.discard })

  function handleNameChange(event: ChangeEvent<HTMLInputElement>) {
    actions.setName(event.target.value)
  }

  function handleNameBlur() {
    void actions.save()
  }

  if (!meta.workspace) {
    return <Paragraph.sm className="text-tertiary">No workspace selected.</Paragraph.sm>
  }

  return (
    <Section>
      <Section.Header title="General" actions={meta.canManage ? <SaveStatus status={state.saveStatus} onRetry={actions.save} /> : undefined} />

      <Section.Body>
        <DividedList>
          <SettingsRow label="Name">
            <FormField label="Workspace name" className="sr-only" fieldClassName="w-full max-w-md">
              <Input
                autoComplete="off"
                name="workspace-name"
                value={state.name}
                onChange={handleNameChange}
                onBlur={handleNameBlur}
                onKeyDown={blurOnEnter}
                placeholder="Workspace name"
                disabled={!meta.canManage}
              />
              {state.validationError ? <FormField.Error>{state.validationError}</FormField.Error> : null}
            </FormField>
          </SettingsRow>

          <SettingsRow label="Slug">
            <Input aria-label="Workspace slug" autoCapitalize="none" autoComplete="off" name="workspace-slug" spellCheck={false} value={meta.workspace.slug} className="max-w-md" disabled readOnly />
          </SettingsRow>
        </DividedList>
      </Section.Body>

      <UnsavedChangesDialog
        open={guard.state.isBlocked}
        onSave={meta.canManage ? guard.actions.saveAndContinue : undefined}
        onDiscard={guard.actions.discardAndContinue}
        onCancel={guard.actions.cancel}
        isSaving={state.isSaving}
        error={state.saveError}
        message={meta.canManage ? "You have unsaved changes to the workspace name. Save them before leaving, or discard to continue." : undefined}
      />
    </Section>
  )
}
