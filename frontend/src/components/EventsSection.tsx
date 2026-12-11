import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { bookEventTickets, fetchUpcomingEvents, searchEvents } from '../lib/api';
import { formatDateTime, hasEventStarted } from '../lib/format';
import type { EventItem, EventSearchFilters } from '../types/api';

interface EventsSectionProps {
  token: string;
}

interface BookingFeedback {
  kind: 'success' | 'error';
  message: string;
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

export function EventsSection({ token }: EventsSectionProps) {
  const [filters, setFilters] = useState<Required<EventSearchFilters>>(EMPTY_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState<Required<EventSearchFilters>>(EMPTY_FILTERS);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [ticketQuantities, setTicketQuantities] = useState<Record<number, string>>({});
  const [bookingEventId, setBookingEventId] = useState<number | null>(null);
  const [bookingFeedback, setBookingFeedback] = useState<Record<number, BookingFeedback>>({});
  const requestIdRef = useRef(0);

  const loadEvents = useCallback(
    async (activeFilters: Required<EventSearchFilters>) => {
      const requestId = ++requestIdRef.current;
      setIsLoading(true);
      setError(null);

      try {
        const response = hasAnyFilter(activeFilters)
          ? await searchEvents(token, activeFilters)
          : await fetchUpcomingEvents(token);

        if (requestId !== requestIdRef.current) {
          return;
        }
        setEvents(response.events);
        setAppliedFilters(activeFilters);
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

  function updateFilter(field: keyof EventSearchFilters, value: string): void {
    setFilters((prev) => ({ ...prev, [field]: value }));
  }

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    void loadEvents(filters);
  }

  function handleClearFilters(): void {
    setFilters(EMPTY_FILTERS);
    void loadEvents(EMPTY_FILTERS);
  }

  function updateQuantity(eventId: number, value: string): void {
    setTicketQuantities((prev) => ({ ...prev, [eventId]: value }));
  }

  async function handleBookSubmit(
    event: FormEvent<HTMLFormElement>,
    eventId: number
  ): Promise<void> {
    event.preventDefault();
    const rawValue = (ticketQuantities[eventId] ?? '1').trim();
    const parsedTickets = /^[1-9]\d*$/.test(rawValue) ? Number(rawValue) : NaN;

    if (!Number.isSafeInteger(parsedTickets) || parsedTickets < 1) {
      setBookingFeedback((prev) => ({
        ...prev,
        [eventId]: {
          kind: 'error',
          message: 'Tickets must be a positive whole number',
        },
      }));
      return;
    }

    setBookingEventId(eventId);
    setBookingFeedback((prev) => {
      const next = { ...prev };
      delete next[eventId];
      return next;
    });

    try {
      const result = await bookEventTickets(token, eventId, parsedTickets);
      setEvents((prev) =>
        prev.map((item) => (item.id === result.event.id ? result.event : item))
      );
      setTicketQuantities((prev) => ({ ...prev, [eventId]: '1' }));
      setBookingFeedback((prev) => ({
        ...prev,
        [eventId]: {
          kind: 'success',
          message: `Booked ${result.booking.tickets} ticket(s) — Total $${result.booking.totalPrice.toFixed(2)}`,
        },
      }));
    } catch (err) {
      setBookingFeedback((prev) => ({
        ...prev,
        [eventId]: {
          kind: 'error',
          message: err instanceof Error ? err.message : 'Failed to book tickets',
        },
      }));
    } finally {
      setBookingEventId(null);
    }
  }

  const isFiltered = hasAnyFilter(appliedFilters);

  return (
    <section aria-labelledby="events-heading" className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 id="events-heading" className="text-2xl font-bold text-slate-900">
              Upcoming Events
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Browse upcoming events or narrow results by name, venue, category, date, or price.
            </p>
          </div>
        </div>

        <form
          onSubmit={handleSearchSubmit}
          noValidate
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          <div>
            <label htmlFor="filter-name" className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Event Name
            </label>
            <input
              id="filter-name"
              name="name"
              type="text"
              value={filters.name}
              onChange={(e) => updateFilter('name', e.target.value)}
              placeholder="e.g. Rock"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label htmlFor="filter-venue" className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Venue
            </label>
            <input
              id="filter-venue"
              name="venue"
              type="text"
              value={filters.venue}
              onChange={(e) => updateFilter('venue', e.target.value)}
              placeholder="e.g. Main Arena"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label htmlFor="filter-category" className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Category
            </label>
            <input
              id="filter-category"
              name="category"
              type="text"
              value={filters.category}
              onChange={(e) => updateFilter('category', e.target.value)}
              placeholder="e.g. concert, sports"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="filter-min-price" className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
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
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label htmlFor="filter-max-price" className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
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
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </div>

          <div>
            <label htmlFor="filter-start-date" className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Start Date
            </label>
            <input
              id="filter-start-date"
              name="startDate"
              type="date"
              value={filters.startDate}
              onChange={(e) => updateFilter('startDate', e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label htmlFor="filter-end-date" className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              End Date
            </label>
            <input
              id="filter-end-date"
              name="endDate"
              type="date"
              value={filters.endDate}
              onChange={(e) => updateFilter('endDate', e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="flex items-end gap-2 sm:col-span-2">
            <button
              type="submit"
              disabled={isLoading}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              Search
            </button>
            <button
              type="button"
              onClick={handleClearFilters}
              disabled={isLoading}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-60"
            >
              Clear filters
            </button>
          </div>
        </form>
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
            className="rounded-lg border border-rose-300 bg-white px-3.5 py-1.5 font-medium text-rose-700 transition hover:bg-rose-100"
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
              className="mt-4 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
            >
              Clear filters
            </button>
          )}
        </div>
      )}

      {!isLoading && !error && events.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {events.map((item) => {
            const isSoldOut = item.seatsAvailable <= 0;
            const isStarted = hasEventStarted(item.dateTime);
            const isUnavailable = isSoldOut || isStarted;
            const isBookingThis = bookingEventId === item.id;
            const feedback = bookingFeedback[item.id];
            const quantity = ticketQuantities[item.id] ?? '1';

            return (
              <article
                key={item.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-indigo-200 hover:shadow-md"
              >
                <div>
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold capitalize text-indigo-700">
                      {item.category}
                    </span>
                    <span className="font-mono text-xs font-medium text-slate-500">
                      {item.eventCode}
                    </span>
                  </div>

                  <h2 className="text-lg font-bold text-slate-900">{item.name}</h2>
                  <p className="mt-1 text-sm text-slate-600">{item.venue}</p>
                  <p className="mt-2 text-xs font-medium text-slate-500">
                    {formatDateTime(item.dateTime)}
                  </p>
                </div>

                <div className="mt-5 space-y-3 border-t border-slate-100 pt-4">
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
                    onSubmit={(e) => void handleBookSubmit(e, item.id)}
                    noValidate
                    className="flex items-center gap-2"
                  >
                    <input
                      id={`tickets-${item.id}`}
                      aria-label={`Tickets for ${item.name}`}
                      type="number"
                      min="1"
                      max={item.seatsAvailable > 0 ? item.seatsAvailable : undefined}
                      disabled={isUnavailable || isBookingThis}
                      value={quantity}
                      onChange={(e) => updateQuantity(item.id, e.target.value)}
                      className="w-20 rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-100 disabled:text-slate-400"
                    />
                    <button
                      type="submit"
                      disabled={isUnavailable || isBookingThis}
                      className="flex-1 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-300"
                    >
                      {isBookingThis ? 'Booking...' : 'Book'}
                    </button>
                  </form>

                  {feedback && (
                    <div
                      role={feedback.kind === 'error' ? 'alert' : 'status'}
                      className={`rounded-lg px-3 py-2 text-xs font-medium ${
                        feedback.kind === 'error'
                          ? 'border border-rose-200 bg-rose-50 text-rose-700'
                          : 'border border-emerald-200 bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      {feedback.message}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
