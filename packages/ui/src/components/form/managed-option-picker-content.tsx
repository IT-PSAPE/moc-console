import { Plus } from '@phosphor-icons/react'
import { Button } from '../controls/button'
import { Alert } from '../feedback/alert'
import { Combobox } from './combobox'
import { ManagedOptionPickerItem } from './managed-option-picker-item'
import { useManagedOptionPicker } from './use-managed-option-picker'

export function ManagedOptionPickerContent() {
    const { state, actions, meta } = useManagedOptionPicker()
    const footer = state.operationError || (meta.canCreate && meta.createLabel) ? <div className="min-w-0 shrink-0 overflow-hidden border-t border-secondary p-1">{state.operationError ? <Alert {...state.operationError} variant="error" action={state.renameOption ? undefined : <Button variant="secondary" size="sm" onClick={actions.retryOperation} disabled={state.busy}>Retry</Button>} /> : null}{!state.operationError && meta.canCreate && meta.createLabel ? <Button variant="ghost" aria-label={`Create “${meta.createLabel}”`} className="h-control landscape:h-control-lg w-full min-w-0 justify-start gap-2 overflow-hidden rounded-md px-2.5" onClick={actions.create} disabled={state.busy}><Plus weight="regular" className="size-4 shrink-0" aria-hidden="true" /><span className="block min-w-0 flex-1 truncate text-left">Create “{meta.createLabel}”</span></Button> : null}</div> : null
    function renderOption(option: never) { return <ManagedOptionPickerItem key={meta.keyOf(option)} option={option} /> }
    return (
        <Combobox.Content empty="No matching options" searchPlaceholder={meta.searchPlaceholder} title={meta.label} footer={footer}>
            {renderOption}
        </Combobox.Content>
    )
}
