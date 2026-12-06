import { SegmentedControl } from '@moc/ui/components/controls/segmented-control'
import { CollectionToolbar } from '@moc/ui/components/layout/collection-toolbar'
import { attentionScopeOptions, type AttentionScope } from './attention-scope'

type AttentionScopeControlProps = { value: AttentionScope; onValueChange: (value: string) => void; fill: boolean }

function renderOption(option: (typeof attentionScopeOptions)[number]) {
  return <SegmentedControl.Item key={option.value} value={option.value}>{option.label}</SegmentedControl.Item>
}

/** Toolbar scope switch between everything and the records that need attention. */
export function AttentionScopeControl({ value, onValueChange, fill }: AttentionScopeControlProps) {
  return (
    <CollectionToolbar.Views className="ml-auto">
      <SegmentedControl aria-label="Attention scope" value={value} onValueChange={onValueChange} fill={fill}>
        {attentionScopeOptions.map(renderOption)}
      </SegmentedControl>
    </CollectionToolbar.Views>
  )
}
