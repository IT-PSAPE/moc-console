import type { ChangeEvent } from "react"
import { Button } from "@moc/ui/components/controls/button"
import { Decision } from "@moc/ui/components/display/decision"
import { Alert } from "@moc/ui/components/feedback/alert"
import { EmptyState } from "@moc/ui/components/feedback/empty-state"
import { Input } from "@moc/ui/components/form/input"
import { CollectionToolbar } from "@moc/ui/components/layout/collection-toolbar"
import { CollapsingActionButton } from "@moc/ui/components/layout/collapsing-action-button"
import { Page } from "@moc/ui/components/layout/page"
import { Drawer } from "@moc/ui/components/overlays/drawer"
import { FunnelSimple as FilterList, Plus, Radio as Antenna, ArrowsClockwise as RefreshDouble, MagnifyingGlass as Search } from '@moc/ui/icons'
import { CreateStreamModal } from "./create-stream-modal"
import { EditMeetingModal } from "./edit-meeting-modal"
import { StreamsFilterDrawer } from "./streams-filter-drawer"
import { StreamListDetail } from "./stream-list-detail"
import { EditStreamModal } from "./edit-stream-modal"
import { PendingCreationsList } from "./pending-creations-list"
import { StreamsList } from "./streams-list"
import { useStreamsCollection } from "./use-streams-collection"
import { providerFailureTitle } from "@/lib/provider-request-error"

export function StreamsCollection() {
  const { state, actions, meta } = useStreamsCollection()
  const { youtube, zoom, pending } = meta
  const filtered = state.searchQuery.trim().length > 0 || meta.hasActiveFilters
  const collectionState = meta.isConnected ? meta.listEntries : null

  function handleSearchChange(event: ChangeEvent<HTMLInputElement>) {
    actions.setSearchQuery(event.target.value)
  }

  function handleSync() {
    void actions.syncConnected()
  }

  function handleRetryYouTubeLoad() {
    void youtube.actions.retryLoad()
  }

  function handleRetryZoomLoad() {
    void zoom.actions.retryLoad()
  }

  function handleRetryLoadErrors() {
    if (youtube.state.loadError) handleRetryYouTubeLoad()
    if (zoom.state.loadError) handleRetryZoomLoad()
  }

  function handleRetryYouTubeSync() {
    void youtube.actions.sync()
  }

  function handleRetryZoomSync() {
    void zoom.actions.sync()
  }

  return (
    <Page>
      <Page.Header>
        <Page.Heading>
          <Page.Title>Streams</Page.Title>
        </Page.Heading>
        <Page.Controls>
          <Input
            aria-label="Search streams and meetings"
            name="stream-search"
            autoComplete="off"
            icon={<Search />}
            placeholder="Search streams and meetings…"
            value={state.searchQuery}
            onChange={handleSearchChange}
          />
          {meta.isConnected ? (
            <CollectionToolbar.FilterButton icon={<FilterList />} count={meta.activeFilterCount} aria-label="Filter streams" onClick={actions.openFilters}>Filter</CollectionToolbar.FilterButton>
          ) : null}
          {meta.isConnected ? (
            <Button.Icon aria-label="Sync streams" variant="secondary" icon={<RefreshDouble />} onClick={handleSync} disabled={meta.isSyncing || !meta.canSync} />
          ) : null}
          {meta.canCreate ? (
            <CollapsingActionButton label="New stream" icon={<Plus />} onClick={actions.openCreate} />
          ) : null}
        </Page.Controls>
      </Page.Header>

      <Page.Content className="flex flex-col gap-4">
        {youtube.meta.isConnected && youtube.meta.needsReauth ? (
          <Alert
            variant="error"
            title="YouTube disconnected"
            description="Reconnect YouTube in Settings to resume syncing, creating, and editing streams."
            action={<Button variant="secondary" onClick={youtube.actions.openSettings}>Open settings</Button>}
          />
        ) : null}
        {zoom.meta.isConnected && zoom.meta.needsReauth ? (
          <Alert
            variant="error"
            title="Zoom disconnected"
            description="Reconnect Zoom in Settings to resume syncing, scheduling, and editing meetings."
            action={<Button variant="secondary" onClick={zoom.actions.openSettings}>Open settings</Button>}
          />
        ) : null}
        {youtube.state.loadError && meta.listEntries.length > 0 ? (
          <Alert variant="error" title="Couldn't load YouTube streams" description={youtube.state.loadError} action={<Button variant="secondary" disabled={youtube.meta.isLoading} onClick={handleRetryYouTubeLoad}>Retry</Button>} />
        ) : null}
        {zoom.state.loadError && meta.listEntries.length > 0 ? (
          <Alert variant="error" title="Couldn't load Zoom meetings" description={zoom.state.loadError} action={<Button variant="secondary" disabled={zoom.meta.isLoading} onClick={handleRetryZoomLoad}>Retry</Button>} />
        ) : null}
        {youtube.state.syncError && !youtube.meta.needsReauth ? (
          <Alert variant="error" title={providerFailureTitle("YouTube", youtube.meta.providerFailure, "YouTube sync failed")} description={youtube.state.syncError} action={<Button variant="secondary" disabled={youtube.state.isSyncing} onClick={handleRetryYouTubeSync}>Retry sync</Button>} />
        ) : null}
        {zoom.state.syncError && !zoom.meta.needsReauth ? (
          <Alert variant="error" title={providerFailureTitle("Zoom", zoom.meta.providerFailure, "Zoom sync failed")} description={zoom.state.syncError} action={<Button variant="secondary" disabled={zoom.state.isSyncing} onClick={handleRetryZoomSync}>Retry sync</Button>} />
        ) : null}
        {pending.meta.isVisible ? (
          <PendingCreationsList
            items={pending.state.items}
            retryingId={pending.state.retryingId}
            isBusy={pending.meta.isBusy}
            dismissTarget={pending.state.dismissTarget}
            dismissOpen={pending.state.dismissOpen}
            dismissError={pending.state.dismissError}
            onRetry={pending.actions.retry}
            onDismiss={pending.actions.requestDismiss}
            onDismissOpenChange={pending.actions.setDismissOpen}
            onConfirmDismiss={pending.actions.confirmDismiss}
          />
        ) : null}
        {meta.isInitialLoading ? <Page.CollectionLoading label="Loading streams" /> : <Decision value={meta.isConnected ? collectionState : null}>
          <Decision.Empty>
            {meta.isConnected ? (
              youtube.state.loadError || zoom.state.loadError ? (
                <EmptyState
                  icon={<Antenna />}
                  title="Couldn't load streams"
                  action={<Button variant="secondary" onClick={handleRetryLoadErrors}>Retry</Button>}
                />
              ) : (
                <EmptyState
                  icon={<Antenna />}
                  title={filtered ? "No streams match your filters" : "No streams scheduled"}
                />
              )
            ) : (
              <EmptyState
                icon={<Antenna />}
                title="Connect a streaming service"
                action={<Button variant="secondary" onClick={youtube.actions.openSettings}>Open settings</Button>}
              />
            )}
          </Decision.Empty>
          <Decision.Data>
            <StreamsList entries={meta.listEntries} onSelectStream={actions.selectStream} onSelectMeeting={actions.selectMeeting} />
          </Decision.Data>
        </Decision>}
      </Page.Content>

      <Drawer mobileSide="bottom" open={state.filterOpen} onOpenChange={actions.setFilterOpen}>
        <StreamsFilterDrawer youtubeFilters={youtube.meta.isConnected ? youtube.meta.filters : null} zoomFilters={zoom.meta.isConnected ? zoom.meta.filters : null} />
      </Drawer>

      <CreateStreamModal
        open={state.createOpen}
        initialTab={state.createTab}
        onOpenChange={actions.setCreateOpen}
        youtubeAvailable={meta.youtubeAvailable}
        zoomAvailable={meta.zoomAvailable}
        youtubePreset={youtube.meta.connection?.presets ?? null}
        onCreateYouTube={youtube.actions.create}
        onCreateZoom={zoom.actions.create}
      />
      {youtube.state.editingStream && <EditStreamModal
        open={youtube.state.modalOpen}
        onOpenChange={youtube.actions.setModalOpen}
        onSubmit={youtube.actions.update}
        stream={youtube.state.editingStream}
      />}
      {zoom.state.editingMeeting && <EditMeetingModal
        open={zoom.state.modalOpen}
        onOpenChange={zoom.actions.setModalOpen}
        onSubmit={zoom.actions.update}
        meeting={zoom.state.editingMeeting}
      />}
    </Page>
  )
}

export const Streams = { Collection: StreamsCollection, Root: StreamListDetail.Root }
