import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { bookEventTickets, fetchUpcomingEvents, searchEvents } from '../lib/api';
import { formatDateTime, hasEventStarted } from '../lib/format';
import type { EventItem, EventSearchFilters } from '../types/api';
import { BookingReviewDialog, type BookingDialogState } from './BookingReviewDialog';
import { EventCoverImage } from './EventCoverImage';
import { EventDetailsDialog } from './EventDetailsDialog';
import { FeaturedEventsStrip } from './FeaturedEventsStrip';
import { FeaturedPosters } from './FeaturedPosters';

interface EventsSectionProps {
  token: string;
  onOpenMyBookings?: () => void;
}

const EMPTY_FILTERS: Required<EventSearchFilters> = {
  name: '',
  venue: '',
  category: '',
  startDate: '',
  endDate: '',
  minPrice: '',
  maxPrice: '',
};

function hasAnyFilter(filters: Required<EventSearchFilters>): boolean {
  return Object.values(filters).some((value) => value.trim().length > 0);
}

export function EventsSection({ token, onOpenMyBookings }: EventsSectionProps) {
  const [filters, setFilters] = useState<Required<EventSearchFilters>>(EMPTY_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState<Required<EventSearchFilters>>(EMPTY_FILTERS);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [featuredEvents, setFeaturedEvents] = useState<EventItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isNarrowMobile, setIsNarrowMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(max-width: 639px)').matches;
  });

  const [ticketQuantities, setTicketQuantities] = useState<Record<number, string>>({});
  const [cardErrors, setCardErrors] = useState<Record<number, string>>({});
  const [detailsEventId, setDetailsEventId] = useState<number | null>(null);
  const [dialogState, setDialogState] = useState<BookingDialogState | null>(null);
  const [isSubmittingBooking, setIsSubmittingBooking] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);

  const requestIdRef = useRef(0);
  const isSubmittingBookingRef = useRef(false);
  const lastTriggerRef = useRef<HTMLElement | null>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  const loadEvents = useCallback(
    async (activeFilters: Required<EventSearchFilters>) => {
      const requestId = ++requestIdRef.current;
      setIsLoading(true);
      setError(null);

      try {
        const filtered = hasAnyFilter(activeFilters);
        const response = filtered
          ? await searchEvents(token, activeFilters)
          : await fetchUpcomingEvents(token);

        if (requestId !== requestIdRef.current) {
          return;
        }
        setEvents(response.events);
        setAppliedFilters(activeFilters);
        if (!filtered) {
          setFeaturedEvents(response.events);
        }
      } catch (err) {
        if (requestId !== requestIdRef.current) {
          return;
        }
        setError(err instanceof Error ? err.message : 'Failed to load events');
      } finally {
        if (requestId === requestIdRef.current) {
          setIsLoading(false);
        }
      }
    },
    [token]
  );

  useEffect(() => {
    void loadEvents(EMPTY_FILTERS);
  }, [loadEvents]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mediaQuery = window.matchMedia('(max-width: 639px)');
    setIsNarrowMobile(mediaQuery.matches);
    const handleChange = (event: MediaQueryListEvent) => {
      setIsNarrowMobile(event.matches);
    };
    mediaQuery.addEventListener('change', handleChange);
    return () => {
      mediaQuery.removeEventListener('change', handleChange);
    };
  }, []);

  useEffect(() => {
    if (!isSearchOpen) {
      return;
    }

    function handlePointerDown(event: MouseEvent): void {
      if (
        searchContainerRef.current &&
        event.target instanceof Node &&
        !searchContainerRef.current.contains(event.target)
      ) {
        setIsSearchOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        setIsSearchOpen(false);
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isSearchOpen]);

  function updateFilter(field: keyof EventSearchFilters, value: string): void {
    setFilters((prev) => ({ ...prev, [field]: value }));
  }

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setIsSearchOpen(false);
    void loadEvents(filters);
  }

  function handleClearFilters(): void {
    setFilters(EMPTY_FILTERS);
    setIsSearchOpen(false);
    void loadEvents(EMPTY_FILTERS);
  }

  function updateQuantity(eventId: number, value: string): void {
    setTicketQuantities((prev) => ({ ...prev, [eventId]: value }));
  }

  function restoreTriggerFocus(): void {
    const trigger = lastTriggerRef.current;
    lastTriggerRef.current = null;
    if (trigger && document.contains(trigger)) {
      trigger.focus();
    }
  }

  function handleOpenDetails(
    eventItem: EventItem,
    triggerElement?: HTMLElement | null
  ): void {
    lastTriggerRef.current =
      triggerElement ??
      (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    setDetailsEventId(eventItem.id);
  }

  function handleCloseDetails(): void {
    setDetailsEventId(null);
    restoreTriggerFocus();
  }

  function handleBookSubmit(
    event: FormEvent<HTMLFormElement>,
    eventItem: EventItem
  ): void {
    event.preventDefault();
    if (eventItem.seatsAvailable <= 0 || hasEventStarted(eventItem.dateTime)) {
      return;
    }

    const rawValue = (ticketQuantities[eventItem.id] ?? '1').trim();
    const parsedTickets = /^[1-9]\d*$/.test(rawValue) ? Number(rawValue) : NaN;

    if (!Number.isSafeInteger(parsedTickets) || parsedTickets < 1) {
      setCardErrors((prev) => ({
        ...prev,
        [eventItem.id]: 'Tickets must be a positive whole number',
      }));
      return;
    }

    setCardErrors((prev) => {
      if (!(eventItem.id in prev)) {
        return prev;
      }
      const next = { ...prev };
      delete next[eventItem.id];
      return next;
    });

    if (detailsEventId === null) {
      const submitButton = event.currentTarget.querySelector('button[type="submit"]');
      lastTriggerRef.current =
        submitButton instanceof HTMLElement
          ? submitButton
          : document.activeElement instanceof HTMLElement
            ? document.activeElement
            : null;
    } else {
      setDetailsEventId(null);
    }

    setDialogError(null);
    setDialogState({
      step: 'review',
      event: eventItem,
      tickets: parsedTickets,
    });
  }

  function handleCloseBookingDialog(): void {
    if (isSubmittingBookingRef.current) {
      return;
    }
    setDialogState(null);
    setDialogError(null);
    restoreTriggerFocus();
  }

  async function handleConfirmBooking(): Promise<void> {
    if (!dialogState || dialogState.step !== 'review' || isSubmittingBookingRef.current) {
      return;
    }

    isSubmittingBookingRef.current = true;
    setIsSubmittingBooking(true);
    setDialogError(null);

    try {
      const result = await bookEventTickets(
        token,
        dialogState.event.id,
        dialogState.tickets
      );
      setEvents((prev) =>
        prev.map((item) => (item.id === result.event.id ? result.event : item))
      );
      setFeaturedEvents((prev) =>
        prev.map((item) => (item.id === result.event.id ? result.event : item))
      );
      setTicketQuantities((prev) => ({ ...prev, [dialogState.event.id]: '1' }));
      setDialogState({
        step: 'confirmed',
        receipt: result,
      });
    } catch (err) {
      setDialogError(
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Failed to book tickets. Please try again.'
      );
    } finally {
      isSubmittingBookingRef.current = false;
      setIsSubmittingBooking(false);
    }
  }

  function handleOpenMyBookings(): void {
    setDialogState(null);
    setDialogError(null);
    lastTriggerRef.current = null;
    onOpenMyBookings?.();
  }

  const activeDialogState: BookingDialogState | null =
    dialogState?.step === 'review'
      ? {
          step: 'review',
          event:
            events.find((item) => item.id === dialogState.event.id) ??
            featuredEvents.find((item) => item.id === dialogState.event.id) ??
            dialogState.event,
          tickets: dialogState.tickets,
        }
      : dialogState;

  const selectedDetailsEvent =
    detailsEventId !== null
      ? events.find((item) => item.id === detailsEventId) ??
        featuredEvents.find((item) => item.id === detailsEventId) ??
        null
      : null;

  const isFiltered = hasAnyFilter(appliedFilters);

  return (
    <div className="space-y-8">
      <section className="relative rounded-3xl border border-slate-200/90 bg-gradient-to-br from-[#FFF5F3] via-white to-white p-6 shadow-sm sm:p-8">
        <div className="max-w-2xl">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FEF1EE] px-3 py-1 text-xs font-semibold text-[#B82B15]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#D4351C]" aria-hidden="true" />
            Live concerts, conferences &amp; nights out
          </span>
          <h1
            id="events-heading"
            className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl"
          >
            Upcoming Events
          </h1>
          <p className="mt-2 text-sm text-slate-600 sm:text-base">
            Explore what&apos;s next — open search to filter by name, venue, category, dates, or budget.
          </p>
        </div>

        <div ref={searchContainerRef} className="relative mt-6">
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-300 bg-white p-2 shadow-sm transition focus-within:border-[#D4351C] focus-within:ring-2 focus-within:ring-[#D4351C]/20">
            <span className="pl-2 text-[#D4351C]" aria-hidden="true">
              <svg viewBox="0 0 20 20" fill="currentColor" className="h-5 w-5">
                <path
                  fillRule="evenodd"
                  d="M9 3.5a5.5 5.5 0 1 0 3.473 9.766l3.63 3.63a.75.75 0 1 0 1.061-1.06l-3.63-3.631A5.5 5.5 0 0 0 9 3.5ZM5 9a4 4 0 1 1 8 0 4 4 0 0 1-8 0Z"
                  clipRule="evenodd"
                />
              </svg>
            </span>

            <input
              id="top-search-input"
              type="search"
              aria-label="Search events"
              aria-expanded={isSearchOpen}
              aria-controls="event-search-panel"
              value={filters.name}
              onFocus={() => setIsSearchOpen(true)}
              onClick={() => setIsSearchOpen(true)}
              onChange={(e) => {
                updateFilter('name', e.target.value);
                setIsSearchOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  setIsSearchOpen(false);
                  void loadEvents(filters);
                }
              }}
              placeholder={
                isNarrowMobile
                  ? 'Search events...'
                  : 'Search events by name, venue, category, date, or price...'
              }
              className="min-w-0 flex-1 bg-transparent px-2 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />

            <button
              type="button"
              onClick={() => setIsSearchOpen((open) => !open)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4351C]"
            >
              {isSearchOpen ? 'Hide filters' : 'Filters'}
            </button>

            {isFiltered && !isSearchOpen && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="rounded-xl bg-[#FEF1EE] px-3.5 py-2 text-xs font-semibold text-[#B82B15] transition hover:bg-[#FDE2DC] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4351C]"
              >
                Reset
              </button>
            )}
          </div>

          {isSearchOpen && (
            <div
              id="event-search-panel"
              role="region"
              aria-label="Search filters"
              className="mt-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xl ring-1 ring-slate-900/5"
            >
              <form
                onSubmit={handleSearchSubmit}
                noValidate
                className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
              >
                <div>
                  <label
                    htmlFor="filter-name"
                    className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600"
                  >
                    Event Name
                  </label>
                  <input
                    id="filter-name"
                    name="name"
                    type="text"
                    value={filters.name}
                    onChange={(e) => updateFilter('name', e.target.value)}
                    placeholder="e.g. Rock"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#D4351C] focus:outline-none focus:ring-2 focus:ring-[#D4351C]/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="filter-venue"
                    className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600"
                  >
                    Venue
                  </label>
                  <input
                    id="filter-venue"
                    name="venue"
                    type="text"
                    value={filters.venue}
                    onChange={(e) => updateFilter('venue', e.target.value)}
                    placeholder="e.g. Main Arena"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#D4351C] focus:outline-none focus:ring-2 focus:ring-[#D4351C]/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="filter-category"
                    className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600"
                  >
                    Category
                  </label>
                  <input
                    id="filter-category"
                    name="category"
                    type="text"
                    value={filters.category}
                    onChange={(e) => updateFilter('category', e.target.value)}
                    placeholder="e.g. concert, sports"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#D4351C] focus:outline-none focus:ring-2 focus:ring-[#D4351C]/20"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label
                      htmlFor="filter-min-price"
                      className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600"
                    >
                      Min Price
                    </label>
                    <input
                      id="filter-min-price"
                      name="minPrice"
                      type="number"
                      min="0"
                      step="any"
                      value={filters.minPrice}
                      onChange={(e) => updateFilter('minPrice', e.target.value)}
                      placeholder="0"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#D4351C] focus:outline-none focus:ring-2 focus:ring-[#D4351C]/20"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="filter-max-price"
                      className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600"
                    >
                      Max Price
                    </label>
                    <input
                      id="filter-max-price"
                      name="maxPrice"
                      type="number"
                      min="0"
                      step="any"
                      value={filters.maxPrice}
                      onChange={(e) => updateFilter('maxPrice', e.target.value)}
                      placeholder="200"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#D4351C] focus:outline-none focus:ring-2 focus:ring-[#D4351C]/20"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="filter-start-date"
                    className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600"
                  >
                    Start Date
                  </label>
                  <input
                    id="filter-start-date"
                    name="startDate"
                    type="date"
                    value={filters.startDate}
                    onChange={(e) => updateFilter('startDate', e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#D4351C] focus:outline-none focus:ring-2 focus:ring-[#D4351C]/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="filter-end-date"
                    className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600"
                  >
                    End Date
                  </label>
                  <input
                    id="filter-end-date"
                    name="endDate"
                    type="date"
                    value={filters.endDate}
                    onChange={(e) => updateFilter('endDate', e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#D4351C] focus:outline-none focus:ring-2 focus:ring-[#D4351C]/20"
                  />
                </div>

                <div className="flex flex-wrap items-end justify-end gap-2 sm:col-span-2">
                  <button
                    type="button"
                    onClick={() => setIsSearchOpen(false)}
                    className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4351C]"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    disabled={isLoading}
                    className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4351C] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    Clear filters
                  </button>
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="rounded-xl bg-[#D4351C] px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#B82B15] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4351C] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    Search
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </section>

      <FeaturedEventsStrip
        events={featuredEvents}
        onSelectEvent={(item) => handleOpenDetails(item)}
      />

      <section aria-labelledby="events-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-bold tracking-tight text-slate-900">
            {isFiltered ? 'Matching events' : 'Browse all upcoming events'}
          </h2>
          {!isLoading && !error && (
            <span className="text-xs font-medium text-slate-500">
              {events.length} {events.length === 1 ? 'event' : 'events'}
            </span>
          )}
        </div>

        {isLoading && (
          <div
            role="status"
            className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm font-medium text-slate-600 shadow-sm"
          >
            Loading upcoming events...
          </div>
        )}

        {!isLoading && error && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void loadEvents(appliedFilters)}
              className="rounded-xl border border-rose-300 bg-white px-3.5 py-1.5 font-medium text-rose-700 transition hover:bg-rose-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4351C]"
            >
              Try again
            </button>
          </div>
        )}

        {!isLoading && !error && events.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center shadow-sm">
            <p className="text-base font-medium text-slate-800">
              {isFiltered
                ? 'No events match your current filters.'
                : 'No upcoming events are available right now.'}
            </p>
            {isFiltered && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="mt-4 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4351C]"
              >
                Clear filters
              </button>
            )}
          </div>
        )}

        {!isLoading && !error && events.length > 0 && (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {events.map((item) => {
              const isSoldOut = item.seatsAvailable <= 0;
              const isStarted = hasEventStarted(item.dateTime);
              const isUnavailable = isSoldOut || isStarted;
              const cardError = cardErrors[item.id];
              const quantity = ticketQuantities[item.id] ?? '1';

              return (
                <article
                  key={item.id}
                  className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:border-[#D4351C]/40 hover:shadow-md"
                >
                  <button
                    type="button"
                    onClick={(e) => handleOpenDetails(item, e.currentTarget)}
                    aria-label={`View details for ${item.name}`}
                    className="group flex flex-1 flex-col text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4351C] focus-visible:ring-inset"
                  >
                    <EventCoverImage
                      event={item}
                      aspectClassName="aspect-video w-full"
                      roundedClassName="rounded-t-2xl"
                    />

                    <div className="flex flex-1 flex-col justify-between p-6 pb-4">
                      <div>
                        <div className="mb-3 flex items-center justify-between gap-2">
                          <span className="inline-flex items-center rounded-full bg-[#FEF1EE] px-2.5 py-0.5 text-xs font-semibold capitalize text-[#B82B15]">
                            {item.category}
                          </span>
                          <span className="font-mono text-xs font-medium text-slate-500">
                            {item.eventCode}
                          </span>
                        </div>

                        <h3 className="text-lg font-bold text-slate-900 transition group-hover:text-[#D4351C]">
                          {item.name}
                        </h3>
                        <p className="mt-1 text-sm text-slate-600">{item.venue}</p>
                        <p className="mt-2 text-xs font-medium text-slate-500">
                          {formatDateTime(item.dateTime)}
                        </p>
                      </div>

                      <span className="mt-3 inline-flex items-center text-xs font-semibold text-[#D4351C]">
                        View event details →
                      </span>
                    </div>
                  </button>

                  <div className="px-6 pb-6">
                    <div className="space-y-3 border-t border-slate-100 pt-4">
                      <div className="flex items-center justify-between">
                        <span className="text-lg font-bold text-slate-900">
                          ${item.ticketPrice.toFixed(2)}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            isStarted
                              ? 'bg-slate-100 text-slate-600'
                              : isSoldOut
                                ? 'bg-rose-50 text-rose-700'
                                : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {isStarted
                            ? 'Event started'
                            : isSoldOut
                              ? 'Sold out'
                              : `${item.seatsAvailable} seats available`}
                        </span>
                      </div>

                      <form
                        onSubmit={(e) => handleBookSubmit(e, item)}
                        noValidate
                        className="flex items-center gap-2"
                      >
                        <input
                          id={`tickets-${item.id}`}
                          aria-label={`Tickets for ${item.name}`}
                          type="number"
                          min="1"
                          max={item.seatsAvailable > 0 ? item.seatsAvailable : undefined}
                          disabled={isUnavailable}
                          value={quantity}
                          onChange={(e) => updateQuantity(item.id, e.target.value)}
                          className="w-20 rounded-xl border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-[#D4351C] focus:outline-none focus:ring-2 focus:ring-[#D4351C]/20 disabled:bg-slate-100 disabled:text-slate-400"
                        />
                        <button
                          type="submit"
                          disabled={isUnavailable}
                          className="flex-1 rounded-xl bg-[#D4351C] px-3.5 py-1.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#B82B15] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4351C] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-300"
                        >
                          Book
                        </button>
                      </form>

                      {cardError && (
                        <div
                          role="alert"
                          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
                        >
                          {cardError}
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <FeaturedPosters />

      {selectedDetailsEvent && (
        <EventDetailsDialog
          event={selectedDetailsEvent}
          quantity={ticketQuantities[selectedDetailsEvent.id] ?? '1'}
          error={cardErrors[selectedDetailsEvent.id]}
          onQuantityChange={(value) => updateQuantity(selectedDetailsEvent.id, value)}
          onBookSubmit={(e) => handleBookSubmit(e, selectedDetailsEvent)}
          onClose={handleCloseDetails}
        />
      )}

      {activeDialogState && (
        <BookingReviewDialog
          state={activeDialogState}
          isSubmitting={isSubmittingBooking}
          error={dialogError}
          onConfirm={() => void handleConfirmBooking()}
          onClose={handleCloseBookingDialog}
          onOpenMyBookings={handleOpenMyBookings}
        />
      )}
    </div>
  );
}
