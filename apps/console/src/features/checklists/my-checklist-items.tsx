import type { ChecklistItem } from "@moc/types/checklists"
import { Link } from "react-router-dom"
import { ArrowUpRight, ListChecks } from "@moc/ui/icons"
import { Button } from "@moc/ui/components/controls/button"
import { GroupedList } from "@moc/ui/components/display/grouped-list"
import { ListItemCard } from "@moc/ui/components/display/list-item-card"
import { Paragraph } from "@moc/ui/components/display/text"
import { Alert } from "@moc/ui/components/feedback/alert"
import { EmptyState } from "@moc/ui/components/feedback/empty-state"
import { Checkbox } from "@moc/ui/components/form/checkbox"
import { Page } from "@moc/ui/components/layout/page"
import { useDetailLinkState } from "@/hooks/use-detail-return"
import { routes } from "@/screens/console-routes"
import { ResourceLoadError } from "@/components/feedback/resource-load-error"
import { ChecklistSaveError } from "./checklist-save-error"
import { useMyChecklistItems, type AssignedChecklistRun } from "./use-my-checklist-items"

export function MyChecklistItems({ search }: { search: string }) {
    const linkState = useDetailLinkState()
    const { state, actions, meta } = useMyChecklistItems(search)

    function renderRun(run: AssignedChecklistRun) {
        function renderItem(item: ChecklistItem) {
            function complete(): void { actions.completeItem(run.id, item.id) }
            return (
                <ListItemCard.Root id={meta.itemRowId(item.id)} key={item.id} className="min-h-control-sm">
                    {meta.canEdit
                        ? <Checkbox className="w-full min-w-0 items-center *:even:mt-0 [&>span]:[overflow-wrap:anywhere]" checked={item.checked} onChange={complete} disabled={Boolean(state.loadError)}>{item.label}</Checkbox>
                        : <Paragraph.sm className="min-w-0 [overflow-wrap:anywhere]">{item.label}</Paragraph.sm>}
                </ListItemCard.Root>
            )
        }
        const href = `/${routes.checklists}/${run.id}`
        return (
            <GroupedList.Group key={run.id}>
                <GroupedList.Header className="px-0 pb-1">
                    <Button.Link render={<Link to={href} state={linkState} />} className="h-auto min-h-control-sm min-w-0 max-w-full whitespace-normal text-left [&>span]:min-w-0 [&>span]:[overflow-wrap:anywhere]" size="sm" variant="ghost" icon={<ArrowUpRight />} iconPosition="trailing">{run.name}</Button.Link>
                </GroupedList.Header>
                <ChecklistSaveError checklistId={run.id} />
                {run.items.length > 0 && <GroupedList.Content>{run.items.map(renderItem)}</GroupedList.Content>}
            </GroupedList.Group>
        )
    }

    function renderItems() {
        if (!state.hasData && state.loadError) return <ResourceLoadError title="Couldn't load your checklist items" error={state.loadError} onRetry={actions.retry} isRetrying={state.fetching} />
        if (state.loading) return <Page.CollectionLoading label="Loading checklist items" />
        return <>
            {state.loadError && <Alert title="Couldn't refresh your checklist items" variant="error" action={<Button size="sm" variant="secondary" onClick={actions.retry} disabled={state.fetching}>Retry</Button>} />}
            {state.groups.length > 0 ? state.groups.map(renderRun) : <EmptyState icon={<ListChecks />} title={search.trim() ? "No assigned items match your search" : "No unfinished items assigned to you"} />}
        </>
    }

    return (
        <GroupedList id={meta.scopeId} role="region" aria-label="My checklist items" tabIndex={-1} className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-brand">
            {renderItems()}
        </GroupedList>
    )
}
