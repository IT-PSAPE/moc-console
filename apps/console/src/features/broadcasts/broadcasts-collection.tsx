import type { Broadcast } from "@moc/types/broadcast/broadcast"
import { Button } from "@moc/ui/components/controls/button"
import { Decision } from "@moc/ui/components/display/decision"
import { GroupedList } from "@moc/ui/components/display/grouped-list"
import { EmptyState } from "@moc/ui/components/feedback/empty-state"
import { Input } from "@moc/ui/components/form/input"
import { Page } from "@moc/ui/components/layout/page"
import { SplitPanel } from "@moc/ui/components/layout/split-panel"
import { ConfirmationDialog } from "@moc/ui/components/overlays/confirmation-dialog"
import { Plus, Radio as Antenna, MagnifyingGlass as Search } from '@moc/ui/icons'
import type { ChangeEvent } from "react"
import { BroadcastDetailPanel } from "./broadcast-detail-panel"
import { BroadcastItem } from "./broadcast-item"
import { BroadcastModal } from "./broadcast-modal"
import { BroadcastsProvider } from "./broadcasts-provider"
import { useBroadcastsCollection } from "./use-broadcasts-collection"
import { ResourceLoadError } from "@/components/feedback/resource-load-error"

function BroadcastsCollection() {
  const { state, actions, meta, deleteDialog } = useBroadcastsCollection()

  function handleSearchChange(event: ChangeEvent<HTMLInputElement>) {
    actions.setSearchQuery(event.target.value)
  }

  function handleDetailOpenChange(open: boolean) {
    if (!open) actions.closeDetail()
  }

  function renderBroadcast(broadcast: Broadcast) {
    return <BroadcastItem key={broadcast.id} broadcast={broadcast} onSelect={actions.selectBroadcast} />
  }

  return (
    <SplitPanel open={state.detailOpen} onOpenChange={handleDetailOpenChange} detailLabel="Broadcast details">
      <SplitPanel.Primary>
        <Page>
          <Page.Header>
            <Page.Heading>
              <Page.Title>Broadcast</Page.Title>
            </Page.Heading>
            <Page.Controls>
              <Input
                aria-label="Search broadcasts"
                name="broadcast-search"
                autoComplete="off"
                icon={<Search />}
                placeholder="Search broadcasts…"
                value={state.searchQuery}
                onChange={handleSearchChange}
              />
              {meta.canCreate ? (
                <Button.Icon aria-label="Create broadcast" variant="secondary" icon={<Plus />} onClick={actions.openCreate} />
              ) : null}
            </Page.Controls>
          </Page.Header>

          <Page.Content className="flex flex-col gap-4">
            {state.isInitialLoadingBroadcasts ? <Page.ContentLoading /> : state.loadError ? (
              <ResourceLoadError icon={<Antenna />} title="Broadcasts couldn't be loaded" error={state.loadError} onRetry={actions.retry} />
            ) : <Decision value={meta.filtered}>
              <Decision.Empty>
                <EmptyState
                  icon={<Antenna />}
                  title={meta.isFiltered ? "No broadcasts match your search" : "No broadcasts yet"}
                  description={meta.isFiltered ? "Try a different title or file name." : "Create a playlist to give listeners a public player link."}
                />
              </Decision.Empty>
              <Decision.Data>
                <GroupedList>
                  <GroupedList.Group>
                    <GroupedList.Content>{meta.filtered.map(renderBroadcast)}</GroupedList.Content>
                  </GroupedList.Group>
                </GroupedList>
              </Decision.Data>
            </Decision>}
          </Page.Content>

          <BroadcastModal
            open={state.editorOpen}
            onOpenChange={actions.setEditorOpen}
            onSubmit={actions.submitEditor}
          />
          <ConfirmationDialog {...deleteDialog} />
        </Page>
      </SplitPanel.Primary>
      <SplitPanel.ResizeHandle />
      <SplitPanel.Detail>
        {state.selectedBroadcast ? (
          <BroadcastDetailPanel key={state.selectedBroadcast.id} broadcast={state.selectedBroadcast} canDelete={meta.canDelete} onDelete={actions.openDelete} />
        ) : <SplitPanel.Pending aria-label="Close broadcast" />}
      </SplitPanel.Detail>
    </SplitPanel>
  )
}

export const Broadcasts = { Collection: BroadcastsCollection, Root: BroadcastsProvider }
