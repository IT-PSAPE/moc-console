import { ScheduleAgendaList } from "@/features/schedule/schedule-agenda-list";
import { Calendar, type CalendarEvent } from "@moc/ui/components/display/calendar";
import { Page } from "@moc/ui/components/layout/page";
import { SegmentedControl } from "@moc/ui/components/controls/segmented-control";
import { Input } from "@moc/ui/components/form/input";
import { FilterMenu } from "@moc/ui/components/overlays/filter-menu";
import { RetryNotification } from "@moc/ui/components/feedback/retry-notification";
import { InteractiveSurface } from "@moc/ui/components/controls/interactive-surface";
import { Label as TextLabel, Paragraph } from "@moc/ui/components/display/text";
import { Link } from "react-router-dom";
import { Calendar as CalendarIcon, MapPin, MagnifyingGlass as Search, Tag as Label } from '@moc/ui/icons';
import type { ChangeEvent } from "react";
import { getEventTime, getVisibleEventTitle } from "@/features/schedule/schedule-events";
import { useSchedule } from "@/features/schedule/use-schedule";
import { scheduleItemTypeOptions, type ScheduleEvent, type ScheduleFilterGroup } from "@/features/schedule/schedule-types";
import { useDetailLinkState } from "@/hooks/use-detail-return";
import { calendarViewOptions } from "@/features/preferences/calendar-view-options";
import { scheduleItemIcons } from "@/features/schedule/schedule-item-icons";
import { ScheduleEventRow } from "@/features/schedule/schedule-event-row";
import { ScheduleDisplayOptionsDrawer } from "@/features/schedule/schedule-display-options-drawer";

const filterIcons = { categories: Label, venueEvents: CalendarIcon, venues: MapPin };
export function SchedulePage() {
  const { state, actions, meta } = useSchedule();
  const { returnTo } = useDetailLinkState();
  const period = meta.periodLabel && <div role="status" aria-atomic="true" aria-busy={state.isInitialLoading || undefined} className="flex flex-wrap items-center gap-x-2">
    <TextLabel.sm className="text-secondary">{meta.periodLabel}</TextLabel.sm>
    {state.isInitialLoading ? <TextLabel.xs className="text-tertiary">Loading work…</TextLabel.xs> : null}
  </div>;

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
  function renderFailure(group: (typeof state.failureGroups)[number]) {
    return <RetryNotification key={group.key} title={group.title} description={group.description} onRetry={group.retry} isRetrying={group.isRetrying} />;
  }
  function renderFilterGroup(group: ScheduleFilterGroup) {
    const Icon = filterIcons[group.name];
    return <FilterMenu.Group key={group.name} active={group.selected.length > 0}>
      <FilterMenu.GroupTrigger icon={<Icon />}>{group.label}</FilterMenu.GroupTrigger>
      <FilterMenu.GroupContent><FilterMenu.Options label={group.label} name={group.name} options={group.options} selected={group.selected} onValueChange={actions.toggleFilter} /></FilterMenu.GroupContent>
    </FilterMenu.Group>;
  }

  function renderFilters() {
    if (meta.isLandscape) {
      return <ScheduleDisplayOptionsDrawer groups={meta.filterGroups} hasActiveFilters={state.hasActiveFilters} itemType={state.itemType} summary={state.displayOptionsSummary} view={state.view} onItemTypeChange={actions.changeItemType} onReset={actions.resetFilters} onValueChange={actions.toggleFilter} onViewChange={actions.changeView} />;
    }
    if (!meta.filterGroups.length) return null;

    return <FilterMenu.Root hasActiveFilters={state.hasActiveFilters} onReset={actions.resetFilters}>
      <FilterMenu.Trigger aria-label="Filter work" />
      <FilterMenu.Content>
        {meta.filterGroups.map(renderFilterGroup)}
        <FilterMenu.Reset />
      </FilterMenu.Content>
    </FilterMenu.Root>;
  }

  const itemTypeControl = (
    <SegmentedControl aria-label="Work item types" className="landscape:hidden" value={state.itemType} onValueChange={actions.changeItemType}>
      {scheduleItemTypeOptions.map(option => <SegmentedControl.Item key={option.value} value={option.value}>{option.label}</SegmentedControl.Item>)}
    </SegmentedControl>
  );
  function renderCalendar() {
    if (state.isSearching) return <ScheduleAgendaList groups={state.agendaGroups} returnTo={returnTo} emptyTitle="No matching work items" isLoading={state.isInitialLoading} />;
    switch (state.view) {
      case "month": return <Calendar.Month className="flex min-h-0 flex-1 flex-col" onDateSelect={actions.selectDate} date={state.month} events={state.events} renderEvent={renderEvent} renderPreviewEvent={renderPreviewEvent} />;
      case "day": return <Calendar.Day date={state.date} events={state.events} renderEvent={renderEvent} currentTimeScrollRequest={state.currentTimeScrollRequest} />;
      case "week": return <Calendar.Week date={state.date} events={state.events} renderEvent={renderEvent} currentTimeScrollRequest={state.currentTimeScrollRequest} />;
      case "agenda": return <ScheduleAgendaList groups={state.agendaGroups} returnTo={returnTo} emptyTitle={state.hasIncompleteEvents ? 'No available work items' : undefined} isLoading={state.isInitialLoading} />;
    }
  }

  return (
    <Page className="flex h-full min-h-0 min-w-0 flex-col">
      <Page.Header className="!max-w-none landscape:flex-nowrap landscape:gap-2 landscape:pb-2 portrait:flex-wrap">
        <Page.Heading><Page.Title>Work</Page.Title></Page.Heading>
        <Page.Controls className="landscape:flex-1 landscape:w-auto landscape:justify-start portrait:w-full portrait:flex-none">
          <Input aria-label="Search work" name="work-search" autoComplete="off" icon={<Search />} placeholder="Search work…" className="w-64 max-w-full" value={state.search} onChange={handleSearchChange} />
        </Page.Controls>
      </Page.Header>
      <Page.Content className="!max-w-none flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-0! pb-0!">
        <Paragraph.xs role="status" aria-atomic="true" className="sr-only">{state.recoveryMessage}</Paragraph.xs>
        {state.failureGroups.map(renderFailure)}
        {state.isLoadingDefaultView ? <Page.ContentLoading /> : <Calendar.Container id={meta.calendarId} role="group" aria-label="Work schedule" tabIndex={-1} className="flex min-h-0 flex-1 flex-col rounded-none border-0 shadow-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-border-brand [&>header]:shrink-0 [&_[data-calendar-month-days]]:min-h-0 [&_[data-calendar-month-days]]:flex-1 [&_[data-calendar-range-root]]:max-h-none [&_[data-calendar-range-root]]:min-h-0 [&_[data-calendar-range-root]]:flex-1">
          <Calendar.Toolbar className="pr-[max(var(--spacing-page-gutter),env(safe-area-inset-right))] pl-[max(var(--spacing-page-gutter),env(safe-area-inset-left))]" leading={itemTypeControl} period={period} view={state.view} views={state.isSearching || meta.isLandscape ? undefined : calendarViewOptions} onViewChange={actions.changeView} onPrevious={handlePrevious} onNext={handleNext} onToday={actions.goToToday}>
            {renderFilters()}
          </Calendar.Toolbar>
          {renderCalendar()}
        </Calendar.Container>}
      </Page.Content>
    </Page>
  );
}
