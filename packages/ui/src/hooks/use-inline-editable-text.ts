import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ChangeEvent, type FocusEvent, type KeyboardEvent, type PointerEvent } from 'react'
import { getErrorMessage } from '@moc/utils/get-error-message'
import type { EditConflictChoice } from '@moc/utils/reconcile-edit'

type InlineEditConflict = { latest: string }
export type InlineEditSaveResult = void | InlineEditConflict

type InlineEditableTextOptions = {
    value: string
    onSave: (value: string, observedValue: string) => InlineEditSaveResult | Promise<InlineEditSaveResult>
    autoEdit?: boolean
    allowEmpty?: boolean
    disabled?: boolean
}

export function useInlineEditableText({ value, onSave, autoEdit, allowEmpty = false, disabled = false }: InlineEditableTextOptions) {
    const [isEditing, setIsEditing] = useState(Boolean(autoEdit && !disabled))
    const [localDraft, setDraft] = useState<string | null>(null)
    const [isSaving, setIsSaving] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [conflict, setConflict] = useState<InlineEditConflict | null>(null)
    const draft = localDraft ?? value
    const observedValueRef = useRef<string | null>(null)
    const inputRef = useRef<HTMLInputElement>(null)
    const triggerRef = useRef<HTMLButtonElement>(null)
    const editorRef = useRef<HTMLSpanElement>(null)
    const hasAutoEdited = useRef(isEditing)
    const editingRef = useRef(isEditing)
    const savingRef = useRef(false)
    const restoreFocus = useRef(false)
    const lifetime = useRef({ active: true })

    useEffect(() => {
        const current = { active: true }
        lifetime.current = current
        return () => { current.active = false }
    }, [])

    useEffect(() => {
        if (!autoEdit || disabled || hasAutoEdited.current) return
        const frame = requestAnimationFrame(() => {
            hasAutoEdited.current = true
            editingRef.current = true
            setIsEditing(true)
        })
        return () => cancelAnimationFrame(frame)
    }, [autoEdit, disabled])

    useLayoutEffect(() => {
        // Move focus before a containing dialog reacts to a removed control.
        if (isEditing) {
            inputRef.current?.focus()
            inputRef.current?.select()
            return
        }
        if (!restoreFocus.current) return
        restoreFocus.current = false
        const active = typeof document === 'undefined' ? null : document.activeElement
        const trigger = triggerRef.current
        if (trigger && (!active || active === document.body || active.contains?.(trigger) || editorRef.current?.contains(active))) trigger.focus()
    }, [isEditing])

    const closeEditor = useCallback((returnFocus: boolean): void => {
        editingRef.current = false
        restoreFocus.current = returnFocus
        observedValueRef.current = null
        setDraft(null)
        setError(null)
        setConflict(null)
        setIsEditing(false)
    }, [])

    const save = useCallback((trimmed: string, observedValue: string, returnFocus: boolean): void => {
        const current = lifetime.current
        setError(null)
        setConflict(null)
        function saved(result: InlineEditSaveResult): void {
            if (!current.active) return
            savingRef.current = false
            setIsSaving(false)
            if (result) {
                setDraft(draft)
                setConflict(result)
                return
            }
            const stillInEditor = editorRef.current?.contains(document.activeElement) === true
            closeEditor(returnFocus && stillInEditor)
        }
        function failed(cause: unknown): void {
            if (!current.active) return
            savingRef.current = false
            setIsSaving(false)
            setDraft(draft)
            setError(getErrorMessage(cause, 'The change could not be saved.'))
        }
        try {
            const result = onSave(trimmed, observedValue)
            if (result && 'then' in result) {
                savingRef.current = true
                setIsSaving(true)
                void result.then(saved, failed)
            } else if (result) {
                saved(result)
            } else {
                closeEditor(returnFocus)
            }
        } catch (cause) { failed(cause) }
    }, [closeEditor, draft, onSave])

    function commit(returnFocus = false): void {
        if (!editingRef.current || savingRef.current || conflict) return
        const trimmed = draft.trim()
        if (disabled || (!allowEmpty && !trimmed) || trimmed === value) {
            closeEditor(returnFocus)
            return
        }
        save(trimmed, observedValueRef.current ?? value, returnFocus)
    }

    function resolveConflict(_id: string, choice: EditConflictChoice): void {
        if (!conflict || disabled || savingRef.current) return
        if (choice === 'latest') {
            closeEditor(true)
            return
        }
        observedValueRef.current = conflict.latest
        inputRef.current?.focus()
        save(draft.trim(), conflict.latest, true)
    }

    function cancel(): void {
        if (!savingRef.current) closeEditor(true)
    }

    function retry(): void { commit(true) }
    function handleActionPointerDown(event: PointerEvent<HTMLButtonElement>): void { event.preventDefault() }

    function handleBlur(event: FocusEvent<HTMLInputElement>): void {
        if (error || conflict) return
        if (event.relatedTarget && event.relatedTarget instanceof Node && editorRef.current?.contains(event.relatedTarget)) return
        commit()
    }

    function handleKeyDown(event: KeyboardEvent): void {
        if (event.key === 'Enter' || event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            if (event.key === 'Enter') commit(true)
            else cancel()
        }
    }

    function handleChange(event: ChangeEvent<HTMLInputElement>): void {
        if (savingRef.current || conflict) return
        const next = event.target.value
        observedValueRef.current = next === value ? null : observedValueRef.current ?? value
        setDraft(next === value ? null : next)
        setError(null)
    }

    function startEditing(): void {
        if (disabled) return
        editingRef.current = true
        setDraft(null)
        setError(null)
        setIsEditing(true)
    }

    return { state: { conflict, draft, isEditing, isSaving, error }, actions: { cancel, commit, resolveConflict, retry, handleActionPointerDown, handleBlur, handleChange, handleKeyDown, startEditing }, meta: { inputRef, triggerRef, editorRef } }
}
