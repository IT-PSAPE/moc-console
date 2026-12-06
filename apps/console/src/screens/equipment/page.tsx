import { Button } from "@moc/ui/components/controls/button";
import { Input } from "@moc/ui/components/form/input";
import { Page } from "@moc/ui/components/layout/page";
import { Drawer } from "@moc/ui/components/overlays/drawer";
import { Columns as ViewColumns3, List, Cube as Box, Plus, MagnifyingGlass as Search, FunnelSimple as FilterList } from '@moc/ui/icons';
import { CollectionEmptyState } from "@/components/feedback/collection-empty-state";
import { EquipmentKitsDialog } from "@/features/equipment/equipment-kits-dialog";
import { EquipmentFilterDrawer } from "@/features/equipment/equipment-filter-drawer";
import { CreateEquipmentModal } from "@/features/equipment/create-equipment-modal";
import { SegmentedControl } from "@moc/ui/components/controls/segmented-control";
import { InventoryListView } from "@/features/equipment/inventory-list";
import { InventoryKanbanView } from "@/features/equipment/inventory-kanban";
import { useEquipmentScreen } from "@/features/equipment/use-equipment-screen";
import type { ChangeEvent } from "react";
import { SplitPanel } from "@moc/ui/components/layout/split-panel";
import { EquipmentPanelContent } from "@/features/equipment/equipment-drawer";
import { CollectionToolbar } from "@moc/ui/components/layout/collection-toolbar";
import { ResourceLoadError } from "@/components/feedback/resource-load-error";

export function EquipmentScreen() {
  const { state, actions, meta } = useEquipmentScreen();
  const { filters } = meta;
  const CollectionContent = state.activeView === "kanban" ? Page.CollectionContent : Page.Content;

  function handleSearchChange(event: ChangeEvent<HTMLInputElement>) {
    filters.setSearch(event.target.value);
  }

  return (
    <SplitPanel open={state.detailOpen} onOpenChange={actions.closeDetail} detailLabel="Equipment details">
      <SplitPanel.Primary>
      <Page>
      <Page.Header>
        <Page.Heading>
          <Page.Title>Equipment</Page.Title>
        </Page.Heading>
        <Page.Controls>
          <Input
            aria-label="Search equipment"
            name="equipment-search"
            autoComplete="off"
            icon={<Search />}
            placeholder="Search equipment…"
            value={filters.filters.search}
            onChange={handleSearchChange}
          />
          <Drawer mobileSide="bottom" defaultSnapPoint={1}>
            <Drawer.Trigger>
              <CollectionToolbar.FilterButton icon={<FilterList />} count={filters.activeFilterCount} aria-label="Filter equipment">Filter</CollectionToolbar.FilterButton>
            </Drawer.Trigger>
            <EquipmentFilterDrawer filters={filters} />
          </Drawer>
          {meta.kitsWorkspaceId && <EquipmentKitsDialog key={meta.kitsWorkspaceId} workspaceId={meta.kitsWorkspaceId} />}
          {meta.canCreate && <Button.Icon
            aria-label="Add equipment"
            variant="secondary"
            icon={<Plus />}
            onClick={actions.openCreate}
          />}
        </Page.Controls>
      </Page.Header>

      <CollectionToolbar className="landscape:hidden">
        <CollectionToolbar.Views>
          <SegmentedControl value={state.activeView} onValueChange={actions.changeView} fill={state.isLandscape} >
            <CollectionToolbar.ViewItem value="list" icon={<List />}>List</CollectionToolbar.ViewItem>
            <CollectionToolbar.ViewItem value="kanban" icon={<ViewColumns3 />} hide={state.isLandscape}>Board</CollectionToolbar.ViewItem>
          </SegmentedControl>
        </CollectionToolbar.Views>
      </CollectionToolbar>

      <CollectionContent>
      {state.isInitialLoading ? <Page.ContentLoading /> : meta.error ? <ResourceLoadError title="Couldn't load equipment" error={meta.error} onRetry={actions.retry} /> : <>
        {filters.filtered.length === 0 && <CollectionEmptyState
          icon={<Box />}
          title="No equipment yet"
          filteredTitle="No equipment matches your filters"
          isFiltered={meta.isFiltered}
          onReset={filters.hasResultFilters ? filters.reset : undefined}
        />}
        {state.activeView === "list" && filters.filtered.length > 0 && <InventoryListView equipment={filters.filtered} onSelect={actions.selectEquipment} />}
        {state.activeView === "kanban" && <InventoryKanbanView equipment={filters.filtered} />}
      </>}
      </CollectionContent>

      <CreateEquipmentModal
        open={state.createOpen}
        onOpenChange={actions.setCreateOpen}
        onCreate={actions.create}
      />
      </Page>
      </SplitPanel.Primary>
      <SplitPanel.ResizeHandle />
      <SplitPanel.Detail>
        {state.selectedEquipment ? <EquipmentPanelContent equipment={state.selectedEquipment} open={state.detailOpen} onClose={actions.closeDetail} /> : <SplitPanel.Pending aria-label="Close equipment" />}
      </SplitPanel.Detail>
    </SplitPanel>
  );
}
