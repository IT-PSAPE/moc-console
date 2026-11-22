import { Card } from '@moc/ui/components/display/card'
import { Kbd } from '@moc/ui/components/display/kbd'
import { Label } from '@moc/ui/components/display/text'
import { SettingsRow } from '@moc/ui/components/display/settings-row'
import { Modal } from '@moc/ui/components/overlays/modal'
import { useSearch } from './search-context'
import { shortcutGroups, type ShortcutGroup } from './shortcut-labels'

function renderKey(key: string) {
    return <Kbd key={key}>{key}</Kbd>
}

function renderShortcut({ label, keys }: ShortcutGroup['shortcuts'][number]) {
    return <SettingsRow key={label} label={label}><span className="flex items-center gap-1">{keys.map(renderKey)}</span></SettingsRow>
}

function renderGroup({ title, shortcuts }: ShortcutGroup) {
    return (
        <section key={title} className="flex flex-col gap-2">
            <Label.xs className="text-quaternary">{title}</Label.xs>
            <Card>{shortcuts.map(renderShortcut)}</Card>
        </section>
    )
}

export function ShortcutsDialog() {
    const { state, actions } = useSearch()

    return (
        <Modal open={state.isShortcutsOpen} onOpenChange={actions.setShortcutsOpen}>
            <Modal.Portal>
                <Modal.Backdrop />
                <Modal.Positioner>
                    <Modal.Panel>
                        <Modal.Header><Label.md>Keyboard shortcuts</Label.md></Modal.Header>
                        <Modal.Content>{shortcutGroups.map(renderGroup)}</Modal.Content>
                    </Modal.Panel>
                </Modal.Positioner>
            </Modal.Portal>
        </Modal>
    )
}
