import { useEffect, useId, useRef, type FormEvent } from 'react';
import { formatDateTime, hasEventStarted } from '../lib/format';
import type { EventItem } from '../types/api';
import { EventCoverImage } from './EventCoverImage';

interface EventDetailsDialogProps {
  event: EventItem;
  quantity: string;
  error?: string;
  onQuantityChange: (value: string) => void;
  onBookSubmit: (e: FormEvent<HTMLFormElement>) => void;
  onClose: () => void;
}

export function EventDetailsDialog({
  event,
  quantity,
  error,
  onQuantityChange,
  onBookSubmit,
  onClose,
}: EventDetailsDialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    dialogRef.current?.focus();
  }, [event.id]);

  useEffect(() => {
    function handleKeyDown(keyboardEvent: KeyboardEvent): void {
      if (keyboardEvent.key === 'Escape') {
        keyboardEvent.preventDefault();
        onClose();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const isSoldOut = event.seatsAvailable <= 0;
  const isStarted = hasEventStarted(event.dateTime);
  const isUnavailable = isSoldOut || isStarted;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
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
        tabIndex={-1}
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl focus:outline-none"
      >
        <EventCoverImage
          event={event}
          aspectClassName="aspect-video w-full"
          roundedClassName="rounded-t-2xl"
          showFallback
        />

        <div className="space-y-5 p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-full bg-[#FEF1EE] px-2.5 py-0.5 text-xs font-semibold capitalize text-[#B82B15]">
                  {event.category}
                </span>
                <span className="font-mono text-xs font-medium text-slate-500">
                  {event.eventCode}
                </span>
              </div>
              <h2 id={titleId} className="mt-2 text-2xl font-bold text-slate-900">
                {event.name}
              </h2>
              <p id={descriptionId} className="mt-1 text-sm text-slate-600">
                {event.venue} · {formatDateTime(event.dateTime)}
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close event details"
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4351C]"
            >
              Close
            </button>
          </div>

          <dl className="grid grid-cols-2 gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Price
              </dt>
              <dd className="mt-1 text-lg font-bold text-slate-900">
                ${event.ticketPrice.toFixed(2)}
              </dd>
            </div>

            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Availability
              </dt>
              <dd className="mt-1">
                <span
                  className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    isStarted
                      ? 'bg-slate-200 text-slate-700'
                      : isSoldOut
                        ? 'bg-rose-50 text-rose-700'
                        : 'bg-emerald-50 text-emerald-700'
                  }`}
                >
                  {isStarted
                    ? 'Event started'
                    : isSoldOut
                      ? 'Sold out'
                      : `${event.seatsAvailable} seats available`}
                </span>
              </dd>
            </div>

            <div className="col-span-2 sm:col-span-1">
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Venue
              </dt>
              <dd className="mt-1 font-medium text-slate-900">{event.venue}</dd>
            </div>
          </dl>

          <form onSubmit={onBookSubmit} noValidate className="flex items-center gap-3">
            <label
              htmlFor={`details-tickets-${event.id}`}
              className="text-sm font-medium text-slate-700"
            >
              Tickets
            </label>
            <input
              id={`details-tickets-${event.id}`}
              aria-label={`Tickets for ${event.name}`}
              type="number"
              min="1"
              max={event.seatsAvailable > 0 ? event.seatsAvailable : undefined}
              disabled={isUnavailable}
              value={quantity}
              onChange={(e) => onQuantityChange(e.target.value)}
              className="w-24 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#D4351C] focus:outline-none focus:ring-2 focus:ring-[#D4351C]/20 disabled:bg-slate-100 disabled:text-slate-400"
            />
            <button
              type="submit"
              disabled={isUnavailable}
              className="flex-1 rounded-xl bg-[#D4351C] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#B82B15] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4351C] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              Book
            </button>
          </form>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
            >
              {error}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
