import { useCallback, useEffect, useRef, useState } from 'react';
import { cancelBooking, fetchMyBookings } from '../lib/api';
import { formatDateTime, hasEventStarted } from '../lib/format';
import type { BookingWithEvent } from '../types/api';

interface BookingsSectionProps {
  token: string;
}

interface ActionFeedback {
  kind: 'success' | 'error';
  message: string;
}

export function BookingsSection({ token }: BookingsSectionProps) {
  const [bookings, setBookings] = useState<BookingWithEvent[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<number | null>(null);
  const [feedbackById, setFeedbackById] = useState<Record<number, ActionFeedback>>({});
  const requestIdRef = useRef(0);

  const loadBookings = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setIsLoading(true);
    setLoadError(null);

    try {
      const response = await fetchMyBookings(token);
      if (requestId !== requestIdRef.current) {
        return;
      }
      setBookings(response.bookings);
    } catch (err) {
      if (requestId !== requestIdRef.current) {
        return;
      }
      setLoadError(err instanceof Error ? err.message : 'Failed to load bookings');
    } finally {
      if (requestId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, [token]);

  useEffect(() => {
    void loadBookings();
  }, [loadBookings]);

  async function handleCancel(bookingId: number): Promise<void> {
    setCancellingId(bookingId);
    setFeedbackById((prev) => {
      const next = { ...prev };
      delete next[bookingId];
      return next;
    });

    try {
      const result = await cancelBooking(token, bookingId);
      setBookings((prev) =>
        prev.map((item) => {
          if (item.id === result.booking.id) {
            return { ...result.booking, event: result.event };
          }
          if (item.eventId === result.event.id) {
            return { ...item, event: result.event };
          }
          return item;
        })
      );
      setFeedbackById((prev) => ({
        ...prev,
        [bookingId]: {
          kind: 'success',
          message: 'Booking cancelled and seats restored.',
        },
      }));
    } catch (err) {
      setFeedbackById((prev) => ({
        ...prev,
        [bookingId]: {
          kind: 'error',
          message: err instanceof Error ? err.message : 'Failed to cancel booking',
        },
      }));
    } finally {
      setCancellingId(null);
    }
  }

  return (
    <section aria-labelledby="bookings-heading" className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 id="bookings-heading" className="text-2xl font-bold text-slate-900">
          My Bookings
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Review your ticket reservations, total prices, and cancel upcoming confirmed bookings.
        </p>
      </div>

      {isLoading && (
        <div
          role="status"
          className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm font-medium text-slate-600 shadow-sm"
        >
          Loading your bookings...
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
            onClick={() => void loadBookings()}
            className="rounded-lg border border-rose-300 bg-white px-3.5 py-1.5 font-medium text-rose-700 transition hover:bg-rose-100"
          >
            Try again
          </button>
        </div>
      )}

      {!isLoading && !loadError && bookings.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center shadow-sm">
          <p className="text-base font-medium text-slate-800">
            You have not booked any tickets yet.
          </p>
        </div>
      )}

      {!isLoading && !loadError && bookings.length > 0 && (
        <div className="space-y-4">
          {bookings.map((booking) => {
            const isConfirmed = booking.status === 'confirmed';
            const isStarted = hasEventStarted(booking.event.dateTime);
            const canCancel = isConfirmed && !isStarted;
            const isCancelling = cancellingId === booking.id;
            const feedback = feedbackById[booking.id];

            return (
              <article
                key={booking.id}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                          isConfirmed
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {booking.status}
                      </span>
                      <span className="inline-flex items-center rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold capitalize text-indigo-700">
                        {booking.event.category}
                      </span>
                      <span className="font-mono text-xs text-slate-500">
                        {booking.event.eventCode}
                      </span>
                    </div>

                    <h2 className="text-lg font-bold text-slate-900">
                      {booking.event.name}
                    </h2>
                    <p className="text-sm text-slate-600">
                      {booking.event.venue} · {formatDateTime(booking.event.dateTime)}
                    </p>
                    <p className="text-xs text-slate-500">
                      {booking.event.seatsAvailable} seats available
                    </p>
                  </div>

                  <div className="text-left sm:text-right">
                    <p className="text-sm font-medium text-slate-700">
                      {booking.tickets} ticket(s) × ${booking.unitPrice.toFixed(2)}
                    </p>
                    <p className="text-lg font-bold text-slate-900">
                      Total: ${booking.totalPrice.toFixed(2)}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Booked {formatDateTime(booking.bookedAt)}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                  <div className="text-xs text-slate-500">
                    {!isConfirmed
                      ? 'This booking has been cancelled.'
                      : isStarted
                        ? 'Event has already started — cancellation unavailable.'
                        : 'Eligible for cancellation before event start.'}
                  </div>

                  {canCancel && (
                    <button
                      type="button"
                      disabled={isCancelling}
                      onClick={() => void handleCancel(booking.id)}
                      className="rounded-lg border border-rose-300 bg-rose-50 px-4 py-1.5 text-sm font-semibold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isCancelling ? 'Cancelling...' : 'Cancel'}
                    </button>
                  )}
                </div>

                {feedback && (
                  <div
                    role={feedback.kind === 'error' ? 'alert' : 'status'}
                    className={`mt-3 rounded-lg px-3.5 py-2 text-xs font-medium ${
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
    </section>
  );
}
