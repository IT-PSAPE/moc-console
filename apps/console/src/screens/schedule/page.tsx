import { ScheduleAgendaList } from "@/features/schedule/schedule-agenda-list";
import { Calendar, type CalendarEvent } from "@moc/ui/components/display/calendar";
import { Page } from "@moc/ui/components/layout/page";
import { SegmentedControl } from "@moc/ui/components/controls/segmented-control";
import { Input } from "@moc/ui/components/form/input";
import { CollectionToolbar } from "@moc/ui/components/layout/collection-toolbar";
import { Dropdown } from "@moc/ui/components/overlays/dropdown";
import { FilterMenu } from "@moc/ui/components/overlays/filter-menu";
import { Alert } from "@moc/ui/components/feedback/alert";
import { LoadingSpinner } from "@moc/ui/components/feedback/spinner";
import { Button } from "@moc/ui/components/controls/button";
import { InteractiveSurface } from "@moc/ui/components/controls/interactive-surface";
import { Paragraph } from "@moc/ui/components/display/text";
import { Link } from "react-router-dom";
import { Calendar as CalendarIcon, CaretDown, MapPin, MagnifyingGlass as Search, Tag as Label } from '@moc/ui/icons';
import type { ChangeEvent } from "react";
import { getEventTime, getVisibleEventTitle } from "@/features/schedule/schedule-events";
import { useSchedule } from "@/features/schedule/use-schedule";
import type { ScheduleEvent } from "@/features/schedule/schedule-types";
import { useDetailLinkState } from "@/hooks/use-detail-return";
import { calendarViewOptions } from "@/features/preferences/calendar-view-options";
import { scheduleItemIcons } from "@/features/schedule/schedule-item-icons";
import { ScheduleEventRow } from "@/features/schedule/schedule-event-row";
import { routes } from "@/screens/console-routes";

const workCollections = [
  { label: "Requests", route: routes.requests, icon: scheduleItemIcons.request },
  { label: "Equipment bookings", route: routes.bookings, icon: scheduleItemIcons["equipment-checkout"] },
  { label: "Venue bookings", route: routes.venues, icon: scheduleItemIcons.venue },
];

function renderCollectionLink({ label, route, icon: Icon }: (typeof workCollections)[number]) {
  return <Dropdown.Link key={route} render={<Link to={`/${route}`} state={{ focusMain: true }} />}><Icon className="size-4" aria-hidden="true" />{label}</Dropdown.Link>;
}

export function SchedulePage() {
  const { state, actions, meta } = useSchedule();
  const { returnTo } = useDetailLinkState();

  function renderEvent(event: CalendarEvent<ScheduleEvent>) {
    const scheduleEvent = event.data;
    if (!scheduleEvent) return null;
    const Icon = scheduleItemIcons[scheduleEvent.kind];
    const time = getEventTime(event, state.view === "day" || state.view === "week");
    const reason = event.id ? state.eventDetails.get(event.id)?.attention : undefined;
    const label = reason ? `${event.label}, ${reason}` : event.label;
    return <InteractiveSurface.Link key={event.id} render={<Link to={scheduleEvent.href} state={{ returnTo }} />} className="block h-full w-full min-w-0" aria-label={label}><Calendar.Event color={event.color} title={label} time={time} icon={<Icon />}>{getVisibleEventTitle(scheduleEvent)}</Calendar.Event></InteractiveSurface.Link>;
  }
  function renderPreviewEvent(event: CalendarEvent<ScheduleEvent>) {
    const item = event.id ? state.eventDetails.get(event.id) : undefined;
    return item ? <ScheduleEventRow item={item} returnTo={returnTo} /> : null;
  }
  function handlePrevious() { actions.changePeriod(-1); }
  function handleNext() { actions.changePeriod(1); }
  function handleSearchChange(event: ChangeEvent<HTMLInputElement>) { actions.changeSearch(event.target.value); }
  function renderFailure(failure: (typeof state.failures)[number]) {
    return <Alert key={failure.key} title={`Couldn't load ${failure.label}`} description={failure.description} variant="error" className="items-center"
      action={<Button variant="secondary" size="sm" aria-label={`Retry ${failure.label}`} onClick={failure.retry} disabled={failure.isRetrying} focusableWhenDisabled aria-busy={failure.isRetrying || undefined}>{failure.isRetrying ? 'Retrying…' : 'Retry'}</Button>}
    />;
  }
  function renderCalendar() {
    if (state.isSearching) return <ScheduleAgendaList groups={state.agendaGroups} returnTo={returnTo} emptyTitle="No matching work items" />;
    switch (state.view) {
      case "month": return <Calendar.Month className="flex min-h-0 flex-1 flex-col" onDateSelect={actions.selectDate} date={state.month} events={state.events} renderEvent={renderEvent} renderPreviewEvent={renderPreviewEvent} />;
      case "day": return <Calendar.Day date={state.date} events={state.events} renderEvent={renderEvent} currentTimeScrollRequest={state.currentTimeScrollRequest} />;
      case "week": return <Calendar.Week date={state.date} events={state.events} renderEvent={renderEvent} currentTimeScrollRequest={state.currentTimeScrollRequest} />;
      case "agenda": return state.agendaGroups.length || !state.isInitialLoading
        ? <ScheduleAgendaList groups={state.agendaGroups} returnTo={returnTo} emptyTitle={state.hasIncompleteEvents ? 'No available work items' : undefined} />
        : null;
    }
  }

  return (
    <Page className="flex h-full min-h-0 min-w-0 flex-col">
      <Page.Header className="!max-w-none">
        <Page.Heading><Page.Title>Work</Page.Title></Page.Heading>
        <Page.Actions>
          <Dropdown placement="bottom-end">
            <Dropdown.Trigger><Button variant="secondary" icon={<CaretDown aria-hidden="true" />} iconPosition="trailing">Collections</Button></Dropdown.Trigger>
            <Dropdown.Panel aria-label="Work collections">{workCollections.map(renderCollectionLink)}</Dropdown.Panel>
          </Dropdown>
        </Page.Actions>
        <Page.Controls>
          <Input aria-label="Search work" name="work-search" autoComplete="off" icon={<Search />} placeholder="Search work…" className="w-64 max-w-full" value={state.search} onChange={handleSearchChange} />
        </Page.Controls>
      </Page.Header>
      <CollectionToolbar className="!max-w-none shrink-0">
        <CollectionToolbar.Views>
          <SegmentedControl aria-label="Work item types" className="portrait:[&>button]:px-2" value={state.itemType} onValueChange={actions.changeItemType}>
            <SegmentedControl.Item value="all">All</SegmentedControl.Item>
            <SegmentedControl.Item value="request">Requests</SegmentedControl.Item>
            <SegmentedControl.Item value="equipment">Equipment</SegmentedControl.Item>
            <SegmentedControl.Item value="venue">Venue</SegmentedControl.Item>
          </SegmentedControl>
        </CollectionToolbar.Views>
      </CollectionToolbar>
      <Page.Content className="!max-w-none flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-0! pb-0!">
        <Paragraph.xs role="status" aria-atomic="true" className="sr-only">{state.recoveryMessage}</Paragraph.xs>
        {state.failures.length ? <Page.Container className="flex max-h-[min(30dvh,14rem)] !max-w-none shrink-0 flex-col gap-2 overflow-y-auto py-2">{state.failures.map(renderFailure)}</Page.Container> : null}
        {state.isLoadingDefaultView ? <Page.ContentLoading /> : <Calendar.Container id={meta.calendarId} role="group" aria-label="Work schedule" tabIndex={-1} className="flex min-h-0 flex-1 flex-col rounded-none border-0 shadow-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-border-brand [&>header]:shrink-0 [&_[data-calendar-month-days]]:min-h-0 [&_[data-calendar-month-days]]:flex-1 [&_[data-calendar-range-root]]:max-h-none [&_[data-calendar-range-root]]:min-h-0 [&_[data-calendar-range-root]]:flex-1">
          <Calendar.Toolbar className="pr-[max(var(--spacing-page-gutter),env(safe-area-inset-right))] pl-[max(var(--spacing-page-gutter),env(safe-area-inset-left))]" date={state.date} view={state.view} views={calendarViewOptions} onViewChange={actions.changeView} onPrevious={handlePrevious} onNext={handleNext} onToday={actions.goToToday}>
            <FilterMenu.Root hasActiveFilters={state.hasActiveFilters} onReset={actions.resetFilters}>
              <FilterMenu.Trigger aria-label="Filter work" />
              <FilterMenu.Content>
                <FilterMenu.Group active={state.selectedCategories.length > 0}>
                  <FilterMenu.GroupTrigger icon={<Label />}>Request types</FilterMenu.GroupTrigger>
                  <FilterMenu.GroupContent><FilterMenu.Options label="Request types" name="categories" options={meta.categoryOptions} selected={state.selectedCategories} onValueChange={actions.toggleFilter} /></FilterMenu.GroupContent>
                </FilterMenu.Group>
                <FilterMenu.Group active={state.selectedVenueEvents.length > 0}>
                  <FilterMenu.GroupTrigger icon={<CalendarIcon />}>Venue event types</FilterMenu.GroupTrigger>
                  <FilterMenu.GroupContent><FilterMenu.Options label="Venue event types" name="venueEvents" options={meta.venueEventOptions} selected={state.selectedVenueEvents} onValueChange={actions.toggleFilter} /></FilterMenu.GroupContent>
                </FilterMenu.Group>
                <FilterMenu.Group active={state.selectedVenues.length > 0}>
                  <FilterMenu.GroupTrigger icon={<MapPin />}>Venue locations</FilterMenu.GroupTrigger>
                  <FilterMenu.GroupContent><FilterMenu.Options label="Venue locations" name="venues" options={meta.venueOptions} selected={state.selectedVenues} onValueChange={actions.toggleFilter} /></FilterMenu.GroupContent>
                </FilterMenu.Group>
                <FilterMenu.Reset />
              </FilterMenu.Content>
            </FilterMenu.Root>
          </Calendar.Toolbar>
          {state.isInitialLoading ? <LoadingSpinner className="shrink-0 py-3" size="sm" /> : null}
          {renderCalendar()}
        </Calendar.Container>}
      </Page.Content>
    </Page>
  );
}
