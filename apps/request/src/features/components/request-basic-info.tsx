import { Input } from '@moc/ui/components/form/input'
import { DateTimeFields } from '@moc/ui/components/form/date-time-fields'
import type { DateTimeFieldsDraftValue } from '@moc/ui/components/form/date-time-fields'
import { FormLabel } from '@moc/ui/components/form/form-label'
import { FieldError } from '@/features/components/field-error'
import type { StepValidationErrors } from '@/features/hooks/use-step-validation'
import { SelectField } from '@moc/ui/components/form/select-field'
import type { RequestFormData } from '@/types/request'
import type { RequestCategoryOption } from '@/types/tracking'
import type { ChangeEvent } from 'react'

type RequestBasicInfoProps = {
  data: RequestFormData
  categories: RequestCategoryOption[]
  categoryUnavailable: boolean
  categoryPlaceholder: string
  onChange: (field: keyof RequestFormData, value: string) => void
  onDueDatePartsChange?: (parts: DateTimeFieldsDraftValue) => void
  errors: StepValidationErrors
}

export function RequestBasicInfo({ data, categories, categoryUnavailable, categoryPlaceholder, onChange, onDueDatePartsChange, errors }: RequestBasicInfoProps) {
  function isSelectedCategory(category: RequestCategoryOption): boolean {
    return category.value === data.category
  }

  const categoryMissing = !categoryUnavailable && Boolean(data.category) && !categories.some(isSelectedCategory)
  const categoryItems = categoryMissing ? [{ value: data.category, label: `${data.category} (unavailable)`, disabled: true }, ...categories] : categories
  const categoryError = errors.category ?? (categoryMissing ? 'This category is no longer available. Choose another category.' : undefined)
  function handleTitleChange(event: ChangeEvent<HTMLInputElement>) {
    onChange('title', event.target.value)
  }

  function handleRequestedByChange(event: ChangeEvent<HTMLInputElement>) {
    onChange('requestedBy', event.target.value)
  }

  function handleCategoryChange(value: string) {
    onChange('category', value)
  }

  function handleDueDateChange(value: string) {
    onChange('dueDate', value)
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <FormLabel label="Title" htmlFor="title" required />
        <Input id="title" aria-label="Title" aria-invalid={Boolean(errors.title) || undefined} aria-describedby={errors.title ? 'title-error' : undefined} name="title" autoComplete="off" placeholder="e.g. Easter service recap video" value={data.title} onChange={handleTitleChange} required />
        <FieldError id="title-error" message={errors.title} />
      </div>

      <div className="flex flex-col gap-1.5">
        <FormLabel label="Requested by" htmlFor="requested-by" required />
        <Input id="requested-by" aria-label="Requested by" aria-invalid={Boolean(errors['requested-by']) || undefined} aria-describedby={errors['requested-by'] ? 'requested-by-error' : undefined} name="requested-by" autoComplete="name" placeholder="e.g. Lead pastor" value={data.requestedBy} onChange={handleRequestedByChange} required />
        <FieldError id="requested-by-error" message={errors['requested-by']} />
      </div>

      <div className="flex flex-col gap-1.5">
        <FormLabel label="Category" htmlFor="category" required />
        <SelectField
          id="category"
          label="Category"
          name="category"
          aria-required
          aria-invalid={Boolean(categoryError) || undefined}
          aria-describedby={categoryError ? 'category-error' : undefined}
          value={data.category}
          items={categoryItems}
          disabled={categoryUnavailable}
          placeholder={categoryPlaceholder}
          onValueChange={handleCategoryChange}
        />
        <FieldError id="category-error" message={categoryError} />
      </div>

      <DateTimeFields
        label="Due date"
        name="due-date"
        required
        value={data.dueDate}
        draftValue={data.dueDateParts}
        onDraftChange={onDueDatePartsChange}
        onChange={handleDueDateChange}
        errorText={errors['due-date-date'] ?? errors['due-date-time']}
      />
    </div>
  )
}
