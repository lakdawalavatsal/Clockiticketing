import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  addEventSeats,
  createEvent,
  deleteEvent,
  fetchUpcomingEvents,
  updateEvent,
} from '../lib/api';
import {
  formatDateTime,
  fromDateTimeLocalValue,
  toDateTimeLocalValue,
} from '../lib/format';
import type { EventInput, EventItem } from '../types/api';

interface AdminSectionProps {
  token: string;
}

interface EventFormState {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: string;
  ticketPrice: string;
  seatsAvailable: string;
}

interface RowFeedback {
  kind: 'success' | 'error';
  message: string;
}

const EMPTY_FORM: EventFormState = {
  eventCode: '',
  name: '',
  venue: '',
  category: '',
  dateTime: '',
  ticketPrice: '',
  seatsAvailable: '',
};

function sortEventsSoonest(events: EventItem[]): EventItem[] {
  return [...events].sort((a, b) => a.dateTime.localeCompare(b.dateTime));
}

export function AdminSection({ token }: AdminSectionProps) {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [formState, setFormState] = useState<EventFormState>(EMPTY_FORM);
  const [editingEventId, setEditingEventId] = useState<number | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const [seatInputs, setSeatInputs] = useState<Record<number, string>>({});
  const [busyEventId, setBusyEventId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [rowFeedback, setRowFeedback] = useState<Record<number, RowFeedback>>({});
  const [listMessage, setListMessage] = useState<string | null>(null);

  const requestIdRef = useRef(0);
  const formHeadingRef = useRef<HTMLHeadingElement>(null);

  const loadEvents = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setIsLoading(true);
    setLoadError(null);

    try {
      const response = await fetchUpcomingEvents(token);
      if (requestId !== requestIdRef.current) {
        return;
      }
      setEvents(sortEventsSoonest(response.events));
    } catch (err) {
      if (requestId !== requestIdRef.current) {
        return;
      }
      setLoadError(err instanceof Error ? err.message : 'Failed to load events');
    } finally {
      if (requestId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, [token]);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  function updateField(field: keyof EventFormState, value: string): void {
    setFormState((prev) => ({ ...prev, [field]: value }));
  }

  function validateFormInput(): EventInput | null {
    const eventCode = formState.eventCode.trim();
    const name = formState.name.trim();
    const venue = formState.venue.trim();
    const category = formState.category.trim();
    const isoDateTime = fromDateTimeLocalValue(formState.dateTime);
    const priceTrimmed = formState.ticketPrice.trim();
    const seatsTrimmed = formState.seatsAvailable.trim();

    const parsedPrice = priceTrimmed ? Number(priceTrimmed) : NaN;
    const parsedSeats = /^\d+$/.test(seatsTrimmed) ? Number(seatsTrimmed) : NaN;

    if (
      !eventCode ||
      !name ||
      !venue ||
      !category ||
      !isoDateTime ||
      !Number.isFinite(parsedPrice) ||
      parsedPrice < 0 ||
      !Number.isSafeInteger(parsedSeats) ||
      parsedSeats < 0
    ) {
      return null;
    }

    return {
      eventCode,
      name,
      venue,
      category,
      dateTime: isoDateTime,
      ticketPrice: parsedPrice,
      seatsAvailable: parsedSeats,
    };
  }

  async function handleFormSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const validated = validateFormInput();
    if (!validated) {
      setFormError(
        'Please complete all event fields with a valid date/time, non-negative price, and whole-number seats.'
      );
      return;
    }

    setIsSaving(true);
    try {
      if (editingEventId === null) {
        const result = await createEvent(token, validated);
        setEvents((prev) => sortEventsSoonest([...prev, result.event]));
        setFormState(EMPTY_FORM);
        setFormSuccess(`Created event "${result.event.name}".`);
      } else {
        const result = await updateEvent(token, editingEventId, validated);
        setEvents((prev) =>
          sortEventsSoonest(
            prev.map((item) => (item.id === result.event.id ? result.event : item))
          )
        );
        setEditingEventId(null);
        setFormState(EMPTY_FORM);
        setFormSuccess(`Updated event "${result.event.name}".`);
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save event');
    } finally {
      setIsSaving(false);
    }
  }

  function startEditing(item: EventItem): void {
    setEditingEventId(item.id);
    setFormError(null);
    setFormSuccess(null);
    setFormState({
      eventCode: item.eventCode,
      name: item.name,
      venue: item.venue,
      category: item.category,
      dateTime: toDateTimeLocalValue(item.dateTime),
      ticketPrice: String(item.ticketPrice),
      seatsAvailable: String(item.seatsAvailable),
    });

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (typeof formHeadingRef.current?.scrollIntoView === 'function') {
      formHeadingRef.current.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        block: 'start',
      });
    }
  }

  function cancelEditing(): void {
    setEditingEventId(null);
    setFormState(EMPTY_FORM);
    setFormError(null);
  }

  async function handleAddSeats(
    event: FormEvent<HTMLFormElement>,
    eventId: number
  ): Promise<void> {
    event.preventDefault();
    const rawSeats = (seatInputs[eventId] ?? '').trim();
    const parsedSeats = /^[1-9]\d*$/.test(rawSeats) ? Number(rawSeats) : NaN;

    if (!Number.isSafeInteger(parsedSeats) || parsedSeats < 1) {
      setRowFeedback((prev) => ({
        ...prev,
        [eventId]: { kind: 'error', message: 'Seats must be a positive whole number' },
      }));
      return;
    }

    setBusyEventId(eventId);
    setRowFeedback((prev) => {
      const next = { ...prev };
      delete next[eventId];
      return next;
    });

    try {
      const result = await addEventSeats(token, eventId, parsedSeats);
      setEvents((prev) =>
        prev.map((item) => (item.id === result.event.id ? result.event : item))
      );
      setSeatInputs((prev) => ({ ...prev, [eventId]: '' }));
      setRowFeedback((prev) => ({
        ...prev,
        [eventId]: {
          kind: 'success',
          message: `Added ${parsedSeats} seat(s). New total: ${result.event.seatsAvailable}.`,
        },
      }));
    } catch (err) {
      setRowFeedback((prev) => ({
        ...prev,
        [eventId]: {
          kind: 'error',
          message: err instanceof Error ? err.message : 'Failed to add seats',
        },
      }));
    } finally {
      setBusyEventId(null);
    }
  }

  async function handleConfirmDelete(eventId: number): Promise<void> {
    setBusyEventId(eventId);
    setListMessage(null);
    setRowFeedback((prev) => {
      const next = { ...prev };
      delete next[eventId];
      return next;
    });

    try {
      await deleteEvent(token, eventId);
      setEvents((prev) => prev.filter((item) => item.id !== eventId));
      setConfirmDeleteId(null);
      if (editingEventId === eventId) {
        cancelEditing();
      }
      setListMessage('Event deleted.');
    } catch (err) {
      setConfirmDeleteId(null);
      setRowFeedback((prev) => ({
        ...prev,
        [eventId]: {
          kind: 'error',
          message: err instanceof Error ? err.message : 'Failed to delete event',
        },
      }));
    } finally {
      setBusyEventId(null);
    }
  }

  return (
    <section aria-labelledby="admin-heading" className="grid gap-6 lg:grid-cols-12">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-5">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div>
            <h1
              id="admin-heading"
              ref={formHeadingRef}
              className="scroll-mt-24 text-xl font-bold text-slate-900"
            >
              {editingEventId === null ? 'Create Event' : 'Edit Event'}
            </h1>
            <p className="mt-1 text-xs text-slate-600">
              {editingEventId === null
                ? 'Publish a new upcoming event for ticket booking.'
                : 'Update all fields on the selected event.'}
            </p>
          </div>

          {editingEventId !== null && (
            <button
              type="button"
              onClick={cancelEditing}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel edit
            </button>
          )}
        </div>

        {formError && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
          >
            {formError}
          </div>
        )}

        {formSuccess && (
          <div
            role="status"
            className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-700"
          >
            {formSuccess}
          </div>
        )}

        <form onSubmit={(e) => void handleFormSubmit(e)} noValidate className="space-y-3.5">
          <div>
            <label htmlFor="admin-event-code" className="mb-1 block text-sm font-medium text-slate-700">
              Event Code
            </label>
            <input
              id="admin-event-code"
              name="eventCode"
              type="text"
              value={formState.eventCode}
              onChange={(e) => updateField('eventCode', e.target.value)}
              placeholder="EVT-201"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#D4351C] focus:outline-none focus:ring-2 focus:ring-[#D4351C]/20"
            />
          </div>

          <div>
            <label htmlFor="admin-event-name" className="mb-1 block text-sm font-medium text-slate-700">
              Event Name
            </label>
            <input
              id="admin-event-name"
              name="name"
              type="text"
              value={formState.name}
              onChange={(e) => updateField('name', e.target.value)}
              placeholder="Summer Music Festival"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#D4351C] focus:outline-none focus:ring-2 focus:ring-[#D4351C]/20"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="admin-venue" className="mb-1 block text-sm font-medium text-slate-700">
                Venue
              </label>
              <input
                id="admin-venue"
                name="venue"
                type="text"
                value={formState.venue}
                onChange={(e) => updateField('venue', e.target.value)}
                placeholder="City Arena"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#D4351C] focus:outline-none focus:ring-2 focus:ring-[#D4351C]/20"
              />
            </div>

            <div>
              <label htmlFor="admin-category" className="mb-1 block text-sm font-medium text-slate-700">
                Category
              </label>
              <input
                id="admin-category"
                name="category"
                type="text"
                value={formState.category}
                onChange={(e) => updateField('category', e.target.value)}
                placeholder="concert"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#D4351C] focus:outline-none focus:ring-2 focus:ring-[#D4351C]/20"
              />
            </div>
          </div>

          <div>
            <label htmlFor="admin-date-time" className="mb-1 block text-sm font-medium text-slate-700">
              Date & Time
            </label>
            <input
              id="admin-date-time"
              name="dateTime"
              type="datetime-local"
              value={formState.dateTime}
              onChange={(e) => updateField('dateTime', e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#D4351C] focus:outline-none focus:ring-2 focus:ring-[#D4351C]/20"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="admin-ticket-price" className="mb-1 block text-sm font-medium text-slate-700">
                Ticket Price
              </label>
              <input
                id="admin-ticket-price"
                name="ticketPrice"
                type="number"
                min="0"
                step="any"
                value={formState.ticketPrice}
                onChange={(e) => updateField('ticketPrice', e.target.value)}
                placeholder="75"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#D4351C] focus:outline-none focus:ring-2 focus:ring-[#D4351C]/20"
              />
            </div>

            <div>
              <label htmlFor="admin-seats-available" className="mb-1 block text-sm font-medium text-slate-700">
                Seats Available
              </label>
              <input
                id="admin-seats-available"
                name="seatsAvailable"
                type="number"
                min="0"
                step="1"
                value={formState.seatsAvailable}
                onChange={(e) => updateField('seatsAvailable', e.target.value)}
                placeholder="150"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#D4351C] focus:outline-none focus:ring-2 focus:ring-[#D4351C]/20"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="w-full rounded-xl bg-[#D4351C] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#B82B15] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4351C] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSaving
              ? 'Saving...'
              : editingEventId === null
                ? 'Create Event'
                : 'Save Changes'}
          </button>
        </form>
      </div>

      <div className="space-y-4 lg:col-span-7">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-xl font-bold text-slate-900">Manage Upcoming Events</h2>
          <p className="mt-1 text-xs text-slate-600">
            Edit details, add seat inventory, or delete events.
          </p>
        </div>

        {listMessage && (
          <div
            role="status"
            className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700"
          >
            {listMessage}
          </div>
        )}

        {isLoading && (
          <div
            role="status"
            className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm font-medium text-slate-600 shadow-sm"
          >
            Loading events...
          </div>
        )}

        {!isLoading && loadError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800"
          >
            <span>{loadError}</span>
            <button
              type="button"
              onClick={() => void loadEvents()}
              className="rounded-lg border border-rose-300 bg-white px-3.5 py-1.5 font-medium text-rose-700 hover:bg-rose-100"
            >
              Try again
            </button>
          </div>
        )}

        {!isLoading && !loadError && events.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600 shadow-sm">
            No upcoming events found. Create one using the form.
          </div>
        )}

        {!isLoading && !loadError && events.length > 0 && (
          <div className="space-y-4">
            {events.map((item) => {
              const isBusy = busyEventId === item.id;
              const feedback = rowFeedback[item.id];
              const isConfirmingDelete = confirmDeleteId === item.id;

              return (
                <article
                  key={item.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-[#FEF1EE] px-2.5 py-0.5 text-xs font-semibold capitalize text-[#B82B15]">
                          {item.category}
                        </span>
                        <span className="font-mono text-xs text-slate-500">
                          {item.eventCode}
                        </span>
                      </div>
                      <h3 className="mt-1 text-lg font-bold text-slate-900">{item.name}</h3>
                      <p className="text-sm text-slate-600">
                        {item.venue} · {formatDateTime(item.dateTime)}
                      </p>
                    </div>

                    <div className="text-left sm:text-right">
                      <p className="text-base font-bold text-slate-900">
                        ${item.ticketPrice.toFixed(2)}
                      </p>
                      <p className="text-xs font-semibold text-emerald-700">
                        {item.seatsAvailable} seats available
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                    <form
                      onSubmit={(e) => void handleAddSeats(e, item.id)}
                      noValidate
                      className="flex items-center gap-2"
                    >
                      <input
                        aria-label={`Seats to add for ${item.name}`}
                        type="number"
                        min="1"
                        step="1"
                        placeholder="50"
                        value={seatInputs[item.id] ?? ''}
                        onChange={(e) =>
                          setSeatInputs((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        disabled={isBusy}
                        className="w-24 rounded-xl border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-[#D4351C] focus:outline-none focus:ring-2 focus:ring-[#D4351C]/20"
                      />
                      <button
                        type="submit"
                        disabled={isBusy}
                        className="rounded-xl border border-[#FAD4CC] bg-[#FEF1EE] px-3 py-1.5 text-xs font-semibold text-[#B82B15] transition hover:bg-[#FDE2DC] disabled:opacity-60"
                      >
                        Add Seats
                      </button>
                    </form>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => startEditing(item)}
                        disabled={isBusy}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
                      >
                        Edit
                      </button>

                      {!isConfirmingDelete ? (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          disabled={isBusy}
                          className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60"
                        >
                          Delete
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleConfirmDelete(item.id)}
                            disabled={isBusy}
                            className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:opacity-60"
                          >
                            Confirm delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            disabled={isBusy}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                          >
                            Cancel
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {feedback && (
                    <div
                      role={feedback.kind === 'error' ? 'alert' : 'status'}
                      className={`mt-3 rounded-lg px-3 py-2 text-xs font-medium ${
                        feedback.kind === 'error'
                          ? 'border border-rose-200 bg-rose-50 text-rose-700'
                          : 'border border-emerald-200 bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      {feedback.message}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
