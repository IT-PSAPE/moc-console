import type { ComponentProps } from 'react'
import { Columns, List } from '../../icons'
import { SegmentedControl } from './segmented-control'

type ListBoardControlProps = Pick<ComponentProps<typeof SegmentedControl>, 'value' | 'onValueChange'>

export function ListBoardControl({ value, onValueChange }: ListBoardControlProps) {
    return (
        <SegmentedControl aria-label="Collection view" value={value} onValueChange={onValueChange} fill>
            <SegmentedControl.Item value="list" icon={<List />}>List</SegmentedControl.Item>
            <SegmentedControl.Item value="kanban" icon={<Columns />}>Board</SegmentedControl.Item>
        </SegmentedControl>
    )
}
