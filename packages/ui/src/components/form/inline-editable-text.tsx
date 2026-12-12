import { Input as BaseInput } from '@base-ui/react/input'
import { Button as BaseButton } from '@base-ui/react/button'
import { cn } from '@moc/utils/cn'
import { useInlineEditableText, type InlineEditSaveResult } from '../../hooks/use-inline-editable-text'
import { useId, type ReactNode } from 'react'
import { Button } from '../controls/button'
import { EditConflictFeedback } from '../feedback/edit-conflict-feedback'

type InlineEditableTextProps = {
    value: string
    onSave: (value: string, observedValue: string) => InlineEditSaveResult | Promise<InlineEditSaveResult>
    renderField?: (field: ReactNode) => ReactNode
    className?: string
    placeholder?: string
    autoEdit?: boolean
    allowEmpty?: boolean
    disabled?: boolean
    ariaLabel?: string
    'aria-label'?: string
    'aria-keyshortcuts'?: string
    wrap?: boolean
}

export function InlineEditableText({ value, onSave, renderField, className, placeholder = 'Untitled', autoEdit, allowEmpty, disabled, ariaLabel, 'aria-label': accessibleLabel, 'aria-keyshortcuts': shortcuts, wrap = false }: InlineEditableTextProps) {
    const { state, actions, meta: { inputRef, triggerRef, editorRef } } = useInlineEditableText({ value, onSave, autoEdit, allowEmpty, disabled })
    const errorId = useId()
    const label = ariaLabel?.trim() || accessibleLabel?.trim()

    if (state.isEditing) {
        const editor = (
            <span ref={editorRef} className={cn('block min-w-0 max-w-full rounded-sm focus-within:outline-1 focus-within:outline-offset-2 focus-within:outline-border-brand', className)}>
              <BaseInput
                ref={inputRef}
                type="text"
                value={state.draft}
                aria-label={label || 'Text'}
                disabled={disabled && !state.isSaving}
                readOnly={state.isSaving || Boolean(state.conflict)}
                aria-busy={state.isSaving || undefined}
                aria-invalid={Boolean(state.error || state.conflict) || undefined}
                aria-describedby={state.error || state.conflict ? errorId : undefined}
                onChange={actions.handleChange}
                onBlur={actions.handleBlur}
                onKeyDown={actions.handleKeyDown}
                className={cn(
                    'bg-transparent border-none focus:!outline-none focus-visible:!outline-0 p-0 m-0 w-full min-w-0 max-w-full',
                    'font-[inherit] text-[inherit] leading-[inherit]',
                    className,
                )}
                placeholder={placeholder}
            />
              {state.error ? <><span id={errorId} role="alert" className="mt-1 block whitespace-normal break-words paragraph-xs text-error [overflow-wrap:anywhere]">{state.error}</span><span className="mt-2 flex gap-2"><Button variant="secondary" size="sm" onPointerDown={actions.handleActionPointerDown} onClick={actions.retry}>Retry</Button><Button variant="ghost" size="sm" onPointerDown={actions.handleActionPointerDown} onClick={actions.cancel}>Cancel</Button></span></> : null}
            </span>
        )
        return (
            <>
                {renderField ? renderField(editor) : editor}
                {state.conflict ? (
                    <div id={errorId}>
                        <EditConflictFeedback
                            conflicts={[{ id: errorId, label: label || 'Text', mine: state.draft.trim() || 'Empty', latest: state.conflict.latest || 'Empty' }]}
                            onResolve={actions.resolveConflict}
                            disabled={disabled}
                        />
                    </div>
                ) : null}
            </>
        )
    }

    const trigger = (
        <BaseButton
            ref={triggerRef}
            type="button"
            aria-label={`Edit ${label || value || placeholder}`}
            disabled={disabled}
            aria-keyshortcuts={shortcuts}
            className={cn('block max-w-full cursor-text select-none text-left', wrap ? 'whitespace-normal break-words [overflow-wrap:anywhere]' : 'truncate', className)}
            onClick={actions.startEditing}
        >
            {value || placeholder}
        </BaseButton>
    )
    return renderField ? renderField(trigger) : trigger
}
