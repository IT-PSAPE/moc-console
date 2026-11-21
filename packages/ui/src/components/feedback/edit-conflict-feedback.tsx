import { cn } from '@moc/utils/cn'
import type { EditConflictDetail } from '@moc/utils/edit-conflict-details'
import type { EditConflictChoice } from '@moc/utils/reconcile-edit'
import { Button } from '../controls/button'
import { ButtonGroup } from '../controls/button-group'
import { Label, Paragraph } from '../display/text'
import { Alert } from './alert'
import { useEditConflictFocus } from '../../hooks/use-edit-conflict-focus'
import type { MouseEvent, RefObject } from 'react'

type EditConflictFeedbackProps = {
  conflicts: readonly EditConflictDetail[]
  onResolve: (id: string, choice: EditConflictChoice) => void
  disabled?: boolean
  className?: string
  focusOnResolved?: RefObject<HTMLElement | null>
}

export function EditConflictFeedback({ conflicts, onResolve, disabled, className, focusOnResolved }: EditConflictFeedbackProps) {
  const { panel, rememberFocus } = useEditConflictFocus(conflicts.length, focusOnResolved)
  function renderConflict({ id, label, mine, latest }: EditConflictDetail) {
    function keepMine(event: MouseEvent<HTMLButtonElement>): void {
      rememberFocus(event.currentTarget)
      onResolve(id, 'mine')
    }
    function useLatest(event: MouseEvent<HTMLButtonElement>): void {
      rememberFocus(event.currentTarget)
      onResolve(id, 'latest')
    }

    return (
      <li key={id} className="min-w-0 space-y-2 border-b border-secondary py-3 last:border-0">
        <Label.sm>{label}</Label.sm>
        <dl className="grid min-w-0 grid-cols-2 gap-3 portrait:grid-cols-1">
          <div className="min-w-0">
            <dt><Label.xs className="text-tertiary">Your edit</Label.xs></dt>
            <dd><Paragraph.sm className="whitespace-pre-wrap [overflow-wrap:anywhere]">{mine}</Paragraph.sm></dd>
          </div>
          <div className="min-w-0">
            <dt><Label.xs className="text-tertiary">Latest saved</Label.xs></dt>
            <dd><Paragraph.sm className="whitespace-pre-wrap [overflow-wrap:anywhere]">{latest}</Paragraph.sm></dd>
          </div>
        </dl>
        <ButtonGroup className="flex-wrap">
          <Button type="button" size="sm" variant="secondary" onClick={keepMine} disabled={disabled} aria-label={`Keep mine for ${label}`}>Keep mine</Button>
          <Button type="button" size="sm" variant="secondary" onClick={useLatest} disabled={disabled} aria-label={`Use latest for ${label}`}>Use latest</Button>
        </ButtonGroup>
      </li>
    )
  }

  if (!conflicts.length) return null
  return (
    <section ref={panel} aria-label="Resolve conflicting edits" className={cn("min-w-0", className)}>
      <Alert variant="warning" title="Some fields changed while you were editing" description="Choose which values to keep before saving." />
      <ul>{conflicts.map(renderConflict)}</ul>
    </section>
  )
}
