import type { ChangeEvent } from 'react'
import { ListChecks as TaskList, Plus, MagnifyingGlass as Search } from '@phosphor-icons/react'
import { DividedList } from '@moc/ui/components/display/divided-list'
import { Button } from '@moc/ui/components/controls/button'
import { Input } from '@moc/ui/components/form/input'
import { Page } from '@moc/ui/components/layout/page'
import { ChecklistDrawerItem } from '@/features/checklists/checklist-drawer-item'
import { CreateChecklistModal } from '@/features/checklists/create-checklist-modal'
import type { Checklist } from '@moc/types/checklists'
import { Decision } from '@moc/ui/components/display/decision'
import { EmptyState } from '@moc/ui/components/feedback/empty-state'
import { useChecklistTemplates } from './use-checklist-templates'
import { ResourceLoadError } from '@/components/feedback/resource-load-error'

export function ChecklistTemplatesScreen() {
    const { state, actions, meta } = useChecklistTemplates()

    if (meta.isInitialLoading) return <Page.Loading />
    if (meta.error) return <Page><Page.Content><ResourceLoadError title="Could not load checklist templates" error={meta.error} onRetry={actions.retry} /></Page.Content></Page>

    function handleSearchChange(event: ChangeEvent<HTMLInputElement>) {
        actions.setSearch(event.target.value)
    }

    function renderTemplate(checklist: Checklist) {
        return <ChecklistDrawerItem key={checklist.id} checklist={checklist} />
    }

    return (
        <Page>
            <Page.Header>
                <Page.Heading>
                    <Page.Title>Checklist templates</Page.Title>
                </Page.Heading>
                <Page.Actions>
                    {meta.canCreate && <Button.Icon aria-label="Create checklist template" variant="secondary" icon={<Plus weight="regular" />} onClick={actions.openCreate} />}
                </Page.Actions>
            </Page.Header>

            <Page.Toolbar>
                <Input aria-label="Search checklist templates" name="checklist-template-search" autoComplete="off" icon={<Search />} placeholder="Search checklist templates…" className="w-64 max-w-full" value={state.search} onChange={handleSearchChange} />
            </Page.Toolbar>

            <Page.Content>
                <Decision value={meta.templates}>
                    <Decision.Empty>
                        <EmptyState
                            icon={<TaskList />}
                            title={state.search.trim() ? "No checklist templates match your search" : "No checklist templates yet"}
                            description={state.search.trim() ? "Try a different search term." : "Create a template to standardize recurring preparation steps."}
                        />
                    </Decision.Empty>
                    <Decision.Data>
                        <DividedList>{meta.templates.map(renderTemplate)}</DividedList>
                    </Decision.Data>
                </Decision>
            </Page.Content>

            <CreateChecklistModal open={state.modalOpen} onOpenChange={actions.setModalOpen} onCreate={actions.create} />
        </Page>
    )
}
