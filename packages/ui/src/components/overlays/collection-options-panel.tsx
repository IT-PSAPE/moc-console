import type { ReactNode } from 'react'
import { ArrowCounterClockwise as Undo } from '../../icons'
import { Button } from '../controls/button'
import { useCollectionOptions } from './collection-options-context'
import { Drawer } from './drawer'
import { Popover } from './popover'

type CollectionOptionsPanelProps = { children: ReactNode }

function ResetButton() {
    const { state, actions } = useCollectionOptions()
    return <Button variant="secondary" icon={<Undo />} onClick={actions.reset} disabled={!state.hasChanges} focusableWhenDisabled>Reset</Button>
}

function OptionsSheet({ children }: CollectionOptionsPanelProps) {
    const { meta } = useCollectionOptions()
    return (
        <Drawer.Portal>
            <Drawer.Backdrop />
            <Drawer.Panel>
                <Drawer.Header><Drawer.Title>{meta.title}</Drawer.Title></Drawer.Header>
                <Drawer.Content className="gap-5">{children}</Drawer.Content>
                <Drawer.Footer>
                    <ResetButton />
                    <Drawer.Close><Button>Done</Button></Drawer.Close>
                </Drawer.Footer>
            </Drawer.Panel>
        </Drawer.Portal>
    )
}

function OptionsMenu({ children }: CollectionOptionsPanelProps) {
    const { meta } = useCollectionOptions()
    return (
        <Popover.Panel aria-label={meta.title} collisionPadding={8} className="max-h-[min(40rem,var(--available-height))] w-88 overflow-hidden">
            <Popover.Content className="gap-4 overscroll-contain p-4">{children}</Popover.Content>
            <div className="flex shrink-0 justify-end border-t border-secondary px-4 py-3"><ResetButton /></div>
        </Popover.Panel>
    )
}

/** Opens beside its button on wide layouts, where the collection stays in view, and as a bottom sheet on phones. */
export function CollectionOptionsPanel({ children }: CollectionOptionsPanelProps) {
    const { state } = useCollectionOptions()
    return state.isSheet ? <OptionsSheet>{children}</OptionsSheet> : <OptionsMenu>{children}</OptionsMenu>
}
