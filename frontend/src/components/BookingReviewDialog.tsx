import { useEffect, useId, useRef } from 'react';
import { formatDateTime } from '../lib/format';
import type { BookingMutationResponse, EventItem } from '../types/api';

export type BookingDialogState =
  | {
      step: 'review';
      event: EventItem;
      tickets: number;
    }
  | {
      step: 'confirmed';
      receipt: BookingMutationResponse;
    };

interface BookingReviewDialogProps {
  state: BookingDialogState;
  isSubmitting: boolean;
  error: string | null;
  onConfirm: () => void;
  onClose: () => void;
  onOpenMyBookings: () => void;
}

export function BookingReviewDialog({
  state,
  isSubmitting,
  error,
  onConfirm,
  onClose,
  onOpenMyBookings,
}: BookingReviewDialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    dialogRef.current?.focus();
  }, [state.step]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape' && !isSubmitting) {
        event.preventDefault();
        onClose();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isSubmitting, onClose]);

  const isConfirmed = state.step === 'confirmed';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        aria-busy={isSubmitting || undefined}
        tabIndex={-1}
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl focus:outline-none"
      >
        {state.step === 'review' ? (
          <ReviewContent
            event={state.event}
            tickets={state.tickets}
            titleId={titleId}
            descriptionId={descriptionId}
            isSubmitting={isSubmitting}
            error={error}
            onConfirm={onConfirm}
            onClose={onClose}
          />
        ) : (
          <ConfirmedContent
            receipt={state.receipt}
            titleId={titleId}
            descriptionId={descriptionId}
            onClose={onClose}
            onOpenMyBookings={onOpenMyBookings}
          />
        )}

        <span className="sr-only" aria-live="polite">
          {isConfirmed ? 'Booking confirmed.' : ''}
        </span>
      </div>
    </div>
  );
}

interface ReviewContentProps {
  event: EventItem;
  tickets: number;
  titleId: string;
  descriptionId: string;
  isSubmitting: boolean;
  error: string | null;
  onConfirm: () => void;
  onClose: () => void;
}

function ReviewContent({
  event,
  tickets,
  titleId,
  descriptionId,
  isSubmitting,
  error,
  onConfirm,
  onClose,
}: ReviewContentProps) {
  const totalPrice = event.ticketPrice * tickets;

  return (
    <div className="space-y-5">
      <div>
        <span className="inline-flex items-center rounded-full bg-[#FEF1EE] px-2.5 py-0.5 text-xs font-semibold text-[#B82B15]">
          Step 1 of 2
        </span>
        <h2 id={titleId} className="mt-2 text-xl font-bold text-slate-900">
          Review your booking
        </h2>
        <p id={descriptionId} className="mt-1 text-sm text-slate-600">
          Check your event details and ticket total before confirming your reservation.
        </p>
      </div>

      <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/70 px-4 text-sm">
        <div className="flex items-start justify-between gap-4 py-3">
          <dt className="font-medium text-slate-600">Event</dt>
          <dd className="text-right font-semibold text-slate-900">
            {event.name}
            <span className="ml-2 font-mono text-xs font-normal text-slate-500">
              {event.eventCode}
            </span>
          </dd>
        </div>

        <div className="flex items-start justify-between gap-4 py-3">
          <dt className="font-medium text-slate-600">Venue</dt>
          <dd className="text-right text-slate-900">{event.venue}</dd>
        </div>

        <div className="flex items-start justify-between gap-4 py-3">
          <dt className="font-medium text-slate-600">Date &amp; time</dt>
          <dd className="text-right text-slate-900">{formatDateTime(event.dateTime)}</dd>
        </div>

        <div className="flex items-start justify-between gap-4 py-3">
          <dt className="font-medium text-slate-600">Ticket quantity</dt>
          <dd className="text-right font-semibold text-slate-900">{tickets}</dd>
        </div>

        <div className="flex items-start justify-between gap-4 py-3">
          <dt className="font-medium text-slate-600">Unit price</dt>
          <dd className="text-right text-slate-900">${event.ticketPrice.toFixed(2)}</dd>
        </div>

        <div className="flex items-start justify-between gap-4 py-3">
          <dt className="font-medium text-slate-600">Seats remaining</dt>
          <dd className="text-right text-slate-900">{event.seatsAvailable} seats remaining</dd>
        </div>

        <div className="flex items-center justify-between gap-4 py-3.5">
          <dt className="text-base font-bold text-slate-900">Total price</dt>
          <dd className="text-lg font-bold text-[#D4351C]">${totalPrice.toFixed(2)}</dd>
        </div>
      </dl>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800"
        >
          {error}
        </div>
      )}

      <div className="flex flex-wrap-reverse items-center justify-end gap-3 pt-1">
        <button
          type="button"
          onClick={onClose}
          disabled={isSubmitting}
          className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4351C] disabled:cursor-not-allowed disabled:opacity-60"
        >
          Go back
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={isSubmitting}
          className="rounded-xl bg-[#D4351C] px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#B82B15] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4351C] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? 'Confirming booking...' : 'Confirm booking'}
        </button>
      </div>
    </div>
  );
}

interface ConfirmedContentProps {
  receipt: BookingMutationResponse;
  titleId: string;
  descriptionId: string;
  onClose: () => void;
  onOpenMyBookings: () => void;
}

function ConfirmedContent({
  receipt,
  titleId,
  descriptionId,
  onClose,
  onOpenMyBookings,
}: ConfirmedContentProps) {
  const { booking, event } = receipt;

  return (
    <div className="space-y-5">
      <div>
        <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
          Reservation complete
        </span>
        <h2 id={titleId} className="mt-2 text-xl font-bold text-slate-900">
          Booking confirmed
        </h2>
        <p id={descriptionId} className="mt-1 text-sm text-slate-600">
          Your seats are reserved. Save your booking reference or view your reservation history.
        </p>
      </div>

      <dl className="divide-y divide-slate-100 rounded-xl border border-emerald-200 bg-emerald-50/40 px-4 text-sm">
        <div className="flex items-start justify-between gap-4 py-3">
          <dt className="font-medium text-slate-600">Booking reference</dt>
          <dd className="font-mono font-bold text-slate-900">#{booking.id}</dd>
        </div>

        <div className="flex items-start justify-between gap-4 py-3">
          <dt className="font-medium text-slate-600">Status</dt>
          <dd className="font-semibold capitalize text-emerald-700">{booking.status}</dd>
        </div>

        <div className="flex items-start justify-between gap-4 py-3">
          <dt className="font-medium text-slate-600">Event</dt>
          <dd className="text-right font-semibold text-slate-900">
            {event.name}
            <span className="ml-2 font-mono text-xs font-normal text-slate-500">
              {event.eventCode}
            </span>
          </dd>
        </div>

        <div className="flex items-start justify-between gap-4 py-3">
          <dt className="font-medium text-slate-600">Venue</dt>
          <dd className="text-right text-slate-900">{event.venue}</dd>
        </div>

        <div className="flex items-start justify-between gap-4 py-3">
          <dt className="font-medium text-slate-600">Date &amp; time</dt>
          <dd className="text-right text-slate-900">{formatDateTime(event.dateTime)}</dd>
        </div>

        <div className="flex items-start justify-between gap-4 py-3">
          <dt className="font-medium text-slate-600">Tickets</dt>
          <dd className="text-right font-semibold text-slate-900">{booking.tickets}</dd>
        </div>

        <div className="flex items-start justify-between gap-4 py-3">
          <dt className="font-medium text-slate-600">Seats remaining</dt>
          <dd className="text-right text-slate-900">{event.seatsAvailable} seats remaining</dd>
        </div>

        <div className="flex items-center justify-between gap-4 py-3.5">
          <dt className="text-base font-bold text-slate-900">Total price</dt>
          <dd className="text-lg font-bold text-slate-900">${booking.totalPrice.toFixed(2)}</dd>
        </div>
      </dl>

      <div className="flex flex-wrap-reverse items-center justify-end gap-3 pt-1">
        <button
          type="button"
          onClick={onClose}
          className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4351C]"
        >
          Done
        </button>
        <button
          type="button"
          onClick={onOpenMyBookings}
          className="rounded-xl bg-[#D4351C] px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#B82B15] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4351C] focus-visible:ring-offset-2"
        >
          Open My Bookings
        </button>
      </div>
    </div>
  );
}
