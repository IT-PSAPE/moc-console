import type { Ref } from 'react'
import { ButtonGroup } from '@moc/ui/components/controls/button-group'
import { Button } from '@moc/ui/components/controls/button'
import { DetailPage } from '@moc/ui/components/layout/detail-page'
import { useIsLandscape } from '@moc/ui/hooks/use-is-landscape'
import { FloppyDisk, ArrowCounterClockwise as UndoAction } from '@moc/ui/icons'
import { TopBarActions } from './topbar'

type DetailEditActionsProps = {
  canSave: boolean
  isSaving: boolean
  label: string
  onDiscard: () => void
  onSave?: () => void
  saveRef: Ref<HTMLButtonElement>
}

/** Save and Discard for a record with unsaved changes: in the top bar on desktop, docked under the thumb on phones. */
export function DetailEditActions({ canSave, isSaving, label, onDiscard, onSave, saveRef }: DetailEditActionsProps) {
  const isPhone = useIsLandscape()
  const buttons = (
    <>
      <Button variant="ghost" icon={<UndoAction />} onClick={onDiscard} disabled={isSaving}>Discard</Button>
      {onSave ? <Button icon={<FloppyDisk />} ref={saveRef} onClick={onSave} disabled={!canSave || isSaving}>{isSaving ? 'Saving…' : 'Save'}</Button> : null}
    </>
  )

  if (isPhone) return <DetailPage.EditBar aria-label={label}>{buttons}</DetailPage.EditBar>

  return <TopBarActions><ButtonGroup aria-label={label} className="order-first">{buttons}</ButtonGroup></TopBarActions>
}
