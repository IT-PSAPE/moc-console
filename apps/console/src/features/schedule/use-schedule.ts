import { useCurrentTime } from "@moc/ui/hooks/use-current-time";
import { useIsLandscape } from "@moc/ui/hooks/use-is-landscape";
import { getScheduleAgendaGroups, getScheduleEventItem, getScheduleSearchGroups } from "./schedule-agenda";
import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { getAgendaEvents, getScheduleEvents, matchesScheduleFilters } from "@/features/schedule/schedule-events";
import { useWorkspace } from "@/lib/workspace-context";
import { useSearchParams } from "react-router-dom";
import { scheduleItemTypeOptions, type ScheduleData, type ScheduleEventType, type ScheduleFilterGroup } from "./schedule-types";
import { getBrowserTimeZone } from "@moc/utils/browser-date-time";
import { getCalendarDateRange, getCalendarDayEvents, getCalendarMonthDays } from "@moc/utils/calendar-date-range";
import { getCalendarPeriodLabel } from "@moc/utils/calendar-presentation";
import { getScheduleCalendarDates, parseScheduleItemType, updateScheduleDateQuery } from "@/features/schedule/schedule-query";
import { calendarViewOptions, getCalendarView } from "@/features/preferences/calendar-view-options";
import { useUserPreferences } from "@/features/preferences/user-preferences-provider";
import { useRequests } from "@/features/requests/request-provider";
import { useEquipment } from "@/features/equipment/equipment-provider";
import { useVenueBookings } from "@/features/venues/venue-bookings-provider";
import { useManagedVenueEventOptions, useManagedVenueOptions } from "@/features/venues/use-managed-venue-option-resource";
import { getWorkspaceResourceState } from "@/data/workspace-resource-cache";
import { groupScheduleFailures, type ScheduleSourceFailure } from "./schedule-failure-groups";

function parseList(value: string | null): string[] { return [...new Set(value?.split(",").filter(Boolean) ?? [])]; }
function hasCustomVenueEvent(bookings: ScheduleData["venueBookings"]): boolean { return bookings.some(booking => Boolean(booking.eventOther)); }

const venueFilterKeys = ["venueEvents", "venues"] as const;
const filterKeys = ["categories", ...venueFilterKeys] as const;

type ScheduleSource = { resource: string; domain: ScheduleEventType; label: string; error: Error | null; reload: () => Promise<void> };
type ScheduleEventSource = ScheduleSource & { isLoading: boolean };

export function useSchedule() {
  const today = useCurrentTime("day");
  const now = useCurrentTime();
  const [currentTimeScrollRequest, setCurrentTimeScrollRequest] = useState(0);
  const { state: preferences } = useUserPreferences();
  const { currentWorkspaceId } = useWorkspace();
  const [retryErrors, setRetryErrors] = useState<Partial<Record<string, Error>>>({});
  const [recovery, setRecovery] = useState<{ workspaceId: string | null; message: string } | null>(null);
  const calendarId = useId();
  const { state: requestState, actions: requestActions } = useRequests();
  const { state: equipmentState, actions: equipmentActions } = useEquipment();
  const { state: venueBookingState, actions: venueBookingActions } = useVenueBookings();
  const managedVenues = useManagedVenueOptions();
  const managedVenueEvents = useManagedVenueEventOptions();
  const { load: loadManagedVenues } = managedVenues;
  const { load: loadManagedVenueEvents } = managedVenueEvents;
  const { loadActiveRequests, retryActiveRequests, retryCategories } = requestActions;
  const { loadBookings, retryBookings } = equipmentActions;
  const { loadBookings: loadVenueBookings, retryBookings: retryVenueBookings } = venueBookingActions;
  const retryVenues = useCallback(() => loadManagedVenues(true), [loadManagedVenues]);
  const retryVenueEvents = useCallback(() => loadManagedVenueEvents(true), [loadManagedVenueEvents]);
  const [searchParams, setSearchParams] = useSearchParams();
  useEffect(() => {
    const scope = searchParams.get("workScope");
    const nextScope = currentWorkspaceId ?? "none";
    if (scope === nextScope) return;
    const next = new URLSearchParams(searchParams);
    if (scope !== null) ["types", "q", ...filterKeys].forEach(key => next.delete(key));
    next.set("workScope", nextScope);
    setSearchParams(next, { replace: true });
  }, [currentWorkspaceId, searchParams, setSearchParams]);
  const { month, date: selectedDate } = useMemo(() => getScheduleCalendarDates(searchParams, today), [searchParams, today]);
  const isLandscape = useIsLandscape();
  // Narrow screens open the agenda; an explicit ?view= always wins.
  const view = getCalendarView(searchParams.get("view"), isLandscape ? "agenda" : preferences.defaultCalendarView);
  const itemType = parseScheduleItemType(searchParams.get("types"));
  const search = searchParams.get("q") ?? "";
  const selectedCategories = useMemo(() => parseList(searchParams.get("categories")), [searchParams]);
  const selectedVenueEvents = useMemo(() => parseList(searchParams.get("venueEvents")), [searchParams]);
  const selectedVenues = useMemo(() => parseList(searchParams.get("venues")), [searchParams]);
  const showRequestFilters = itemType === "all" || itemType === "request";
  const showVenueFilters = itemType === "all" || itemType === "venue";
  const hasRequestFilters = showRequestFilters && selectedCategories.length > 0;
  const hasVenueFilters = showVenueFilters && (selectedVenueEvents.length > 0 || selectedVenues.length > 0);
  const hasActiveFilters = hasRequestFilters || hasVenueFilters;
  const eventTypes = useMemo<ScheduleEventType[]>(() => {
    if (itemType !== "all") return [itemType];
    // In All, the active filter groups tell us which kinds of work to show.
    const types: ScheduleEventType[] = [];
    if (hasRequestFilters) types.push("request");
    if (hasVenueFilters) types.push("venue");
    return types;
  }, [hasRequestFilters, hasVenueFilters, itemType]);
  const displayTimezone = getBrowserTimeZone();
  const data = useMemo<ScheduleData>(() => ({
    requests: requestState.activeRequests,
    bookings: equipmentState.bookings,
    venueBookings: venueBookingState.bookings,
  }), [requestState.activeRequests, equipmentState.bookings, venueBookingState.bookings]);
  useEffect(() => {
    void loadActiveRequests();
    void loadBookings();
    void loadVenueBookings();
  }, [loadActiveRequests, loadBookings, loadVenueBookings]);
  const allEvents = useMemo(() => getScheduleEvents(data, displayTimezone, now), [data, displayTimezone, now]);
  const isSearching = search.trim() !== "";
  const periodLabel = !isSearching && view !== "agenda" ? getCalendarPeriodLabel(selectedDate, view) : null;
  const viewEvents = useMemo(() => {
    // Search looks across every loaded event so hits outside the visible period stay reachable.
    if (isSearching) return allEvents;
    if (view === "agenda") return getAgendaEvents(allEvents, today);
    if (view === "month") {
      const days = getCalendarMonthDays(month);
      return allEvents.filter(event => days.some(day => getCalendarDayEvents([event], day).length > 0));
    }
    const days = getCalendarDateRange(selectedDate, view === "week" ? 7 : 1);
    return allEvents.filter(event => days.some(day => getCalendarDayEvents([event], day).length > 0));
  }, [allEvents, isSearching, month, selectedDate, today, view]);
  const events = useMemo(() => viewEvents.filter(event => matchesScheduleFilters(event, { types: eventTypes, search, categories: selectedCategories, venueEvents: selectedVenueEvents, venues: selectedVenues })), [viewEvents, eventTypes, search, selectedCategories, selectedVenueEvents, selectedVenues]);
  const filterOptions = useMemo(() => ({
    categories: requestState.requestCategories.map(({ key, name, active }) => ({ value: key, label: name, active })),
    venueEvents: [
      ...managedVenueEvents.options.map(({ id, name, active }) => ({ value: id, label: name, active })),
      ...(hasCustomVenueEvent(data.venueBookings) ? [{ value: "other", label: "Other" }] : []),
    ],
    venues: managedVenues.options.map(({ id, name, active }) => ({ value: id, label: name, active })),
  }), [data.venueBookings, managedVenueEvents.options, managedVenues.options, requestState.requestCategories]);
  const agendaGroups = useMemo(() => isSearching ? getScheduleSearchGroups(events, filterOptions, now) : getScheduleAgendaGroups(events, filterOptions, now), [events, filterOptions, isSearching, now]);
  const eventDetails = useMemo(() => new Map(events.flatMap(event => {
    const item = getScheduleEventItem(event, filterOptions, { now, timezone: displayTimezone });
    return item && event.id ? [[event.id, item] as const] : [];
  })), [displayTimezone, events, filterOptions, now]);
  const setParamList = useCallback((key: string, values: string[]) => {
    const next = new URLSearchParams(searchParams);
    if (values.length) next.set(key, values.join(",")); else next.delete(key);
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);
  const changeItemType = useCallback((value: string) => {
    const nextType = parseScheduleItemType(value);
    setParamList("types", nextType === "all" ? [] : [nextType]);
  }, [setParamList]);
  const changeSearch = useCallback((value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set("q", value); else next.delete("q");
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);
  const changeView = useCallback((nextView: string) => {
    if (!calendarViewOptions.some(option => option.value === nextView)) return;
    const next = new URLSearchParams(searchParams);
    next.set("view", nextView);
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);
  const selectDate = useCallback((nextDate: Date) => {
    setSearchParams(updateScheduleDateQuery(searchParams, nextDate), { replace: true });
  }, [searchParams, setSearchParams]);
  const changeDate = useCallback((offset: number) => {
    const nextDate = new Date(selectedDate);
    nextDate.setDate(nextDate.getDate() + offset);
    selectDate(nextDate);
  }, [selectDate, selectedDate]);
  const changePeriod = useCallback((direction: -1 | 1) => {
    if (view === "month") {
      const lastDay = new Date(month.getFullYear(), month.getMonth() + direction + 1, 0).getDate();
      selectDate(new Date(month.getFullYear(), month.getMonth() + direction, Math.min(selectedDate.getDate(), lastDay)));
      return;
    }
    changeDate(direction * (view === "week" ? 7 : 1));
  }, [changeDate, month, selectDate, selectedDate, view]);
  const goToToday = useCallback(() => {
    selectDate(new Date());
    setCurrentTimeScrollRequest((request) => request + 1);
  }, [selectDate]);
  const toggleValue = useCallback((key: string, values: string[], value: string) => setParamList(key, values.includes(value) ? values.filter((item) => item !== value) : [...values, value]), [setParamList]);
  const toggleFilter = useCallback((name: string, value: string) => {
    if (name === "categories") toggleValue("categories", selectedCategories, value);
    if (name === "venueEvents") toggleValue("venueEvents", selectedVenueEvents, value);
    if (name === "venues") toggleValue("venues", selectedVenues, value);
  }, [selectedCategories, selectedVenueEvents, selectedVenues, toggleValue]);
  const resetFilters = useCallback(() => {
    const next = new URLSearchParams(searchParams);
    if (showRequestFilters) next.delete("categories");
    if (showVenueFilters) venueFilterKeys.forEach(key => next.delete(key));
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams, showRequestFilters, showVenueFilters]);
  const eventSources = useMemo<ScheduleEventSource[]>(() => [
    { resource: 'requests:active', domain: 'request', label: 'requests', isLoading: requestState.isInitialLoadingActive, error: requestState.activeError, reload: retryActiveRequests },
    { resource: 'bookings', domain: 'equipment', label: 'equipment bookings', isLoading: equipmentState.isInitialLoadingBookings, error: equipmentState.bookingsError, reload: retryBookings },
    { resource: 'venue-bookings', domain: 'venue', label: 'venue bookings', isLoading: venueBookingState.isInitialLoading, error: venueBookingState.error, reload: retryVenueBookings },
  ], [equipmentState.bookingsError, equipmentState.isInitialLoadingBookings, requestState.activeError, requestState.isInitialLoadingActive, retryActiveRequests, retryBookings, retryVenueBookings, venueBookingState.error, venueBookingState.isInitialLoading]);
  const filterSources = useMemo<ScheduleSource[]>(() => [
    { resource: 'request-categories', domain: 'request', label: 'request types', error: requestState.categoriesError, reload: retryCategories },
    { resource: 'venue-events', domain: 'venue', label: 'venue event types', error: managedVenueEvents.error, reload: retryVenueEvents },
    { resource: 'venues', domain: 'venue', label: 'venue locations', error: managedVenues.error, reload: retryVenues },
  ], [managedVenueEvents.error, managedVenues.error, requestState.categoriesError, retryCategories, retryVenueEvents, retryVenues]);
  const visibleEventSources = useMemo(() => eventSources.filter(source => eventTypes.length === 0 || eventTypes.includes(source.domain)), [eventSources, eventTypes]);
  const visibleFilterSources = useMemo(() => filterSources.filter(source => source.domain === 'request' ? showRequestFilters : showVenueFilters), [filterSources, showRequestFilters, showVenueFilters]);
  const getSourceKey = useCallback((source: ScheduleSource) => `${currentWorkspaceId}:${source.resource}`, [currentWorkspaceId]);
  const getSourceFailure = useCallback((source: ScheduleSource): ScheduleSourceFailure[] => {
    const key = getSourceKey(source);
    const previousError = retryErrors[key];
    const error = source.error ?? previousError;
    if (!error) return [];

    async function retry(): Promise<void> {
      if (previousError) return;
      const activeElement = document.activeElement;
      setRetryErrors(current => ({ ...current, [key]: error }));
      setRecovery(null);
      try {
        await source.reload();
        const resourceState = getWorkspaceResourceState(currentWorkspaceId, source.resource);
        if (resourceState.isLoaded && !resourceState.error) {
          const focusReturnedFromRetry = activeElement instanceof HTMLElement
            && (document.activeElement === activeElement || (!activeElement.isConnected && document.activeElement === document.body));
          if (focusReturnedFromRetry) document.getElementById(calendarId)?.focus();
          setRecovery({ workspaceId: currentWorkspaceId, message: `Finished loading ${source.label}.` });
        }
      } finally {
        setRetryErrors(current => {
          const next = { ...current };
          delete next[key];
          return next;
        });
      }
    }

    return [{ key, label: source.label, description: error.message, error, isRetrying: Boolean(previousError), retry }];
  }, [calendarId, currentWorkspaceId, getSourceKey, retryErrors]);
  const eventFailures = useMemo(() => visibleEventSources.flatMap(getSourceFailure), [getSourceFailure, visibleEventSources]);
  const failures = useMemo(() => [...eventFailures, ...visibleFilterSources.flatMap(getSourceFailure)], [eventFailures, getSourceFailure, visibleFilterSources]);
  const failureGroups = useMemo(() => groupScheduleFailures(failures), [failures]);
  const isInitialLoading = visibleEventSources.some(source => source.isLoading && !retryErrors[getSourceKey(source)]);
  const isLoadingDefaultView = !isLandscape && preferences.isLoading && !calendarViewOptions.some(option => option.value === searchParams.get('view'));
  const filterGroups: ScheduleFilterGroup[] = [];
  if (showRequestFilters) {
    filterGroups.push({ name: "categories", label: "Request types", options: filterOptions.categories, selected: selectedCategories });
  }
  if (showVenueFilters) {
    filterGroups.push(
      { name: "venueEvents", label: "Venue event types", options: filterOptions.venueEvents, selected: selectedVenueEvents },
      { name: "venues", label: "Venue locations", options: filterOptions.venues, selected: selectedVenues },
    );
  }

  const activeFilterCount = Number(showRequestFilters && selectedCategories.length > 0)
    + Number(showVenueFilters && selectedVenueEvents.length > 0)
    + Number(showVenueFilters && selectedVenues.length > 0);
  const typeLabel = scheduleItemTypeOptions.find(option => option.value === itemType)?.label ?? scheduleItemTypeOptions[0].label;
  const viewLabel = calendarViewOptions.find(option => option.value === view)?.label ?? calendarViewOptions[0].label;
  const filterSummary = activeFilterCount ? `${activeFilterCount} filter${activeFilterCount === 1 ? '' : 's'}` : '';
  const displayOptionsSummary = [typeLabel, viewLabel, filterSummary].filter(Boolean).join(' · ');

  return {
    state: { events, agendaGroups, isSearching, eventDetails, failures, failureGroups, recoveryMessage: recovery?.workspaceId === currentWorkspaceId ? recovery.message : '', hasIncompleteEvents: eventFailures.length > 0, isInitialLoading, isLoadingDefaultView, month, date: selectedDate, view, itemType, search, hasActiveFilters, activeFilterCount, displayOptionsSummary, currentTimeScrollRequest },
    actions: {
      changeView, changeItemType, changeSearch, changePeriod, selectDate, goToToday, resetFilters,
      toggleFilter,
    },
    meta: {
      calendarId,
      periodLabel,
      isLandscape,
      filterGroups,
    },
  };
}
