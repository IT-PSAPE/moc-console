import { TextArea } from '@moc/ui/components/form/text-area'
import { FormLabel } from '@moc/ui/components/form/form-label'
import type { RequestFormData } from '@/types/request'
import type { ChangeEvent } from 'react'
import { FieldError } from './field-error'
import type { StepValidationErrors } from '@/features/hooks/use-step-validation'

type RequestFlowProps = {
  data: RequestFormData
  onChange: (field: keyof RequestFormData, value: string) => void
  errors: StepValidationErrors
}

export function RequestFlow({ data, onChange, errors }: RequestFlowProps) {
  function handleChange(event: ChangeEvent<HTMLTextAreaElement>) {
    onChange('flow', event.target.value)
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <FormLabel label="Flow of events" htmlFor="flow" optional />
        <TextArea id="flow" aria-label="Flow of events" aria-invalid={Boolean(errors.flow) || undefined} aria-describedby={errors.flow ? 'flow-error' : undefined} name="flow" placeholder="Describe the sequence or flow of events…" value={data.flow} onChange={handleChange} rows={6} />
        <FieldError id="flow-error" message={errors.flow} />
      </div>
    </div>
  )
}
