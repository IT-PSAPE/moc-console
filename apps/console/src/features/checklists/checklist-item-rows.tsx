import type { ComponentType, ReactNode } from 'react'
import type { ChecklistItem } from '@moc/types/checklists'
import { DraggableCheckRow } from './draggable-check-row'
import { DropIndicatorLine } from './drop-indicator-line'

type ChecklistItemRowsProps = {
    items: ChecklistItem[]
    activeId: string | null
    overId: string | null
    activeIndex: number
    onToggle: (id: string) => void
    onRename: (id: string, label: string) => void
    onDelete: (id: string) => void
    itemSlot?: ComponentType<{ item: ChecklistItem }>
    children?: ReactNode
}

export function ChecklistItemRows({ items, activeId, overId, activeIndex, onToggle, onRename, onDelete, itemSlot: ItemSlot, children }: ChecklistItemRowsProps) {
    function renderItem(item: ChecklistItem, index: number) {
        const itemDndId = `item:${item.id}`
        const isOverTarget = overId === itemDndId && activeId && activeId !== itemDndId
        const showAbove = isOverTarget && (activeIndex === -1 || activeIndex > index)
        const showBelow = isOverTarget && activeIndex !== -1 && activeIndex < index
        return (
            <div key={item.id} className="relative">
                {showAbove && <DropIndicatorLine />}
                <DraggableCheckRow item={item} onToggle={onToggle} onRename={onRename} onDelete={onDelete} itemSlot={ItemSlot} />
                {showBelow && <DropIndicatorLine />}
            </div>
        )
    }

    return <>{items.map(renderItem)}{children}</>
}
