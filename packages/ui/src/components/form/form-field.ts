import { FormFieldError } from "./form-field-error"
import { FormFieldHint } from "./form-field-hint"
import { FormFieldRoot } from "./form-field-root"

export const FormField = Object.assign(FormFieldRoot, {
    Hint: FormFieldHint,
    Error: FormFieldError,
})
