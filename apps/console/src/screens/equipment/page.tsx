import { Button } from "@moc/ui/components/controls/button";
import { Input } from "@moc/ui/components/form/input";
import { Page } from "@moc/ui/components/layout/page";
import { Cube as Box, Plus, MagnifyingGlass as Search } from '@moc/ui/icons';
import { CollectionEmptyState } from "@/components/feedback/collection-empty-state";
import { EquipmentKitsDialog } from "@/features/equipment/equipment-kits-dialog";
import { CreateEquipmentModal } from "@/features/equipment/create-equipment-modal";
import { InventoryListView } from "@/features/equipment/inventory-list";
import { InventoryKanbanView } from "@/features/equipment/inventory-kanban";
import { useEquipmentScreen } from "@/features/equipment/use-equipment-screen";
import type { ChangeEvent } from "react";
import { SplitPanel } from "@moc/ui/components/layout/split-panel";
import { EquipmentPanelContent } from "@/features/equipment/equipment-drawer";
import { EquipmentOptions } from "@/features/equipment/equipment-options";
import { AppliedFilters } from "@moc/ui/components/layout/applied-filters";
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
            placeholder="Search…"
            value={filters.filters.search}
            onChange={handleSearchChange}
          />
          <EquipmentOptions filters={filters} view={state.activeView} onViewChange={actions.changeView} />
          {meta.kitsWorkspaceId && <EquipmentKitsDialog key={meta.kitsWorkspaceId} workspaceId={meta.kitsWorkspaceId} />}
          {meta.canCreate && <Button.Icon
            aria-label="Add equipment"
            variant="secondary"
            icon={<Plus />}
            onClick={actions.openCreate}
          />}
        </Page.Controls>
      </Page.Header>

      <AppliedFilters filters={filters.applied} />

      <CollectionContent>
      {state.isInitialLoading ? <Page.CollectionLoading label="Loading equipment" /> : meta.error ? <ResourceLoadError title="Couldn't load equipment" error={meta.error} onRetry={actions.retry} /> : <>
        {filters.filtered.length === 0 && <CollectionEmptyState
          icon={<Box />}
          title="No equipment yet"
          filteredTitle="No equipment matches your filters"
          isFiltered={meta.isFiltered}
          onReset={filters.hasResultFilters ? filters.reset : undefined}
        />}
        {state.activeView === "list" && filters.filtered.length > 0 && <InventoryListView equipment={filters.filtered} onSelect={actions.selectEquipment} />}
        {state.activeView === "kanban" && filters.filtered.length > 0 && <InventoryKanbanView equipment={filters.filtered} />}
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
