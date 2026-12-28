import { SegmentedControl } from '@moc/ui/components/controls/segmented-control'
import { CollectionOptions } from '@moc/ui/components/overlays/collection-options'
import { attentionScopeOptions, type AttentionScope } from './attention-scope'

type AttentionScopeGroupProps = { value: AttentionScope; onValueChange: (value: string) => void }

function renderOption(option: (typeof attentionScopeOptions)[number]) {
  return <SegmentedControl.Item key={option.value} value={option.value}>{option.label}</SegmentedControl.Item>
}

/** Switches a collection between everything and the records that need attention. */
export function AttentionScopeGroup({ value, onValueChange }: AttentionScopeGroupProps) {
  return (
    <CollectionOptions.Group label="Show">
      <SegmentedControl aria-label="Attention scope" value={value} onValueChange={onValueChange} fill>
        {attentionScopeOptions.map(renderOption)}
      </SegmentedControl>
    </CollectionOptions.Group>
  )
}
