import { Button } from '@moc/ui/components/controls/button'
import { CheckboxGroup } from '@moc/ui/components/form/checkbox-group'
import { CollectionOptions } from '@moc/ui/components/overlays/collection-options'
import { FunnelSimple } from '@moc/ui/icons'
import { useOverviewContext } from './overview-context'

export function OverviewFilter() {
  const { state, actions, meta } = useOverviewContext()

  function renderKind(option: (typeof meta.filterOptions)[number]) {
    return <CheckboxGroup.Item key={option.value} value={option.value}>{option.label}</CheckboxGroup.Item>
  }

  return <CollectionOptions.Root title="Filter overview" hasChanges={state.overridden} onReset={actions.resetKinds}>
    <CollectionOptions.Trigger>
      <Button variant="secondary" size="sm" icon={<FunnelSimple />} aria-label="Filter overview" aria-pressed={state.overridden} className={state.overridden ? 'text-brand' : undefined} disabled={state.filtersDisabled}>Filter</Button>
    </CollectionOptions.Trigger>
    <CollectionOptions.Panel>
      <CollectionOptions.Group label="Show in your agenda">
        <CheckboxGroup.Root label="Overview items" className="-my-1.5 gap-0 landscape:-my-3" values={state.kinds} onValueChange={actions.changeKinds}>{meta.filterOptions.map(renderKind)}</CheckboxGroup.Root>
      </CollectionOptions.Group>
    </CollectionOptions.Panel>
  </CollectionOptions.Root>
}
