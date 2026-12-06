import { Check, MapPin, PencilSimple as EditPencil, Plus, MagnifyingGlass as Search, X as Xmark } from '@moc/ui/icons'
import type { Venue } from "@moc/types/venues"
import { Button } from "@moc/ui/components/controls/button"
import { Input } from "@moc/ui/components/form/input"
import { FormField } from "@moc/ui/components/form/form-field"
import { Label } from "@moc/ui/components/display/text"
import { Modal } from "@moc/ui/components/overlays/modal"
import { Notification } from "@moc/ui/components/feedback/notification"
import { EmptyState } from "@moc/ui/components/feedback/empty-state"
import { CollapsingActionButton } from "@moc/ui/components/layout/collapsing-action-button"
import { Page } from "@moc/ui/components/layout/page"
import { Card } from "@moc/ui/components/display/card"
import { Table } from "@moc/ui/components/display/table"
import { Badge } from "@moc/ui/components/display/badge"
import { Toggle } from "@moc/ui/components/form/toggle"
import { ResourceLoadError } from "@/components/feedback/resource-load-error"
import { useVenueCatalog } from "@/features/venue-catalog/use-venue-catalog"

export function VenueCatalogPage() {
  const { state, actions, meta } = useVenueCatalog()
  function renderVenue(venue: Venue) {
    return <Table.Row key={venue.id}>
      <Table.Cell className="max-w-0 landscape:px-2">{state.editingId === venue.id ? <Input aria-label={`Venue name for ${venue.name}`} disabled={state.saving} value={state.editName} onChange={actions.changeEditName} autoFocus onKeyDown={actions.editKeyDownFor(venue)} /> : <Label.sm className="block truncate text-primary" title={venue.name}>{venue.name}</Label.sm>}</Table.Cell>
      <Table.Cell className="landscape:px-2">{meta.canUpdate ? <Toggle checked={venue.active} onChange={actions.changeActiveFor(venue)} disabled={state.saving} aria-label={`${venue.active ? "Mark" : "Make"} ${venue.name} ${venue.active ? "unavailable" : "available"}`} /> : <Badge color={venue.active ? "green" : "gray"} label={venue.active ? "Yes" : "No"} />}</Table.Cell>
      <Table.Cell className="text-right landscape:px-2">{meta.canUpdate ? state.editingId === venue.id ? <div className="flex justify-end gap-1"><Button.Icon aria-label="Save venue name" icon={<Check />} variant="ghost" size="sm" disabled={!actions.nameAvailable(state.editName, venue.id) || state.saving} onClick={actions.saveEditFor(venue)} /><Button.Icon aria-label="Cancel venue rename" icon={<Xmark />} variant="ghost" size="sm" disabled={state.saving} onClick={actions.cancelEdit} /></div> : <Button.Icon aria-label={`Rename ${venue.name}`} icon={<EditPencil />} variant="ghost" size="sm" disabled={state.saving} onClick={actions.beginEditFor(venue)} /> : null}</Table.Cell>
    </Table.Row>
  }

  return <Page>
    {state.updateError ? <Notification title={state.updateError.title} description={state.updateError.description} variant="error" /> : null}
    <Page.Header>
      <Page.Heading><Page.Title>Venues</Page.Title></Page.Heading>
      <Page.Controls>
        <Input aria-label="Search venues" name="venue-catalog-search" autoComplete="off" icon={<Search />} placeholder="Search venues…" value={state.search} onChange={actions.changeSearch} />
        {meta.canCreate ? <CollapsingActionButton label="New venue" icon={<Plus />} onClick={actions.openCreate} /> : null}
      </Page.Controls>
    </Page.Header>
    <Page.Content>
      {meta.isInitialLoading ? <Page.ContentLoading /> : meta.error ? <ResourceLoadError title="Couldn't load venues" error={meta.error} onRetry={actions.retry} /> : state.visibleVenues.length === 0 ? <EmptyState icon={<MapPin />} title={state.search.trim() ? "No venues match your search" : "No venues yet"} action={state.search.trim() ? <Button variant="secondary" onClick={actions.resetSearch}>Clear search</Button> : undefined} /> : <Card><Table className="w-full table-fixed"><Table.Head><Table.Row><Table.Header className="landscape:px-2">Name</Table.Header><Table.Header className="w-32 landscape:w-20 landscape:px-2">Available</Table.Header><Table.Header className="w-32 text-right landscape:w-28 landscape:px-2">Actions</Table.Header></Table.Row></Table.Head><Table.Body>{state.visibleVenues.map(renderVenue)}</Table.Body></Table></Card>}
    </Page.Content>
    {meta.canCreate ? <Modal open={state.createOpen} onOpenChange={actions.changeCreateOpen} closeOnEscape={!state.saving} closeOnBackdropClick={!state.saving}>
      <Modal.Portal>
        <Modal.Backdrop />
        <Modal.Positioner>
          <Modal.Panel>
            <Modal.Header><Label.md>Add venue</Label.md></Modal.Header>
            <Modal.Form onSubmit={actions.create}>
            {state.createError ? <Notification title={state.createError.title} description={state.createError.description} variant="error" /> : null}
            <Modal.Content>
              <FormField label="Name" required>
                <Input aria-label="New venue name" name="new-venue-name" autoComplete="off" placeholder="Venue name" value={state.newName} onChange={actions.changeNewName} disabled={state.saving} />
                {state.newNameError ? <FormField.Error>{state.newNameError}</FormField.Error> : null}
              </FormField>
            </Modal.Content>
            <Modal.Footer>
              <Button variant="secondary" onClick={actions.closeCreate} disabled={state.saving}>Cancel</Button>
              <Button type="submit" disabled={state.saving}>{state.saving ? "Adding…" : "Add venue"}</Button>
            </Modal.Footer>
            </Modal.Form>
          </Modal.Panel>
        </Modal.Positioner>
      </Modal.Portal>
    </Modal> : null}
  </Page>
}
