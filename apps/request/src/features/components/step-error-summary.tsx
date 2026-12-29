import { Button } from '@moc/ui/components/controls/button'
import { Alert } from '@moc/ui/components/feedback/alert'
import { focusFormField } from '@/features/focus-field'
import type { StepValidationErrors } from '@/features/hooks/use-step-validation'
import type { MouseEvent } from 'react'

type StepErrorSummaryProps = {
  errors: StepValidationErrors
}

// The summary is the one live announcement. Each field is described by its own
// message through aria-describedby, which is read when the field takes focus.
export function StepErrorSummary({ errors }: StepErrorSummaryProps) {
  const entries = Object.entries(errors)

  function renderEntry([id, message]: [string, string]) {
    function handleClick(event: MouseEvent<HTMLElement>) {
      event.preventDefault()
      focusFormField(id)
    }

    return (
      <li key={id}>
        <Button.Link variant="link" render={<a href={`#${id}`} />} onClick={handleClick} className="text-error underline whitespace-normal text-left">{message}</Button.Link>
      </li>
    )
  }

  if (entries.length === 0) return null

  return <Alert title="Check this step" variant="error" style="filled" aria-live="polite" className="mb-4 [&>span:last-child]:w-full" action={<ul className="flex flex-col gap-1">{entries.map(renderEntry)}</ul>} />
}
