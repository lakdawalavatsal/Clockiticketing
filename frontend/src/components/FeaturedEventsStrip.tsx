import { useEffect, useState, type FocusEvent } from 'react';
import { formatDateTime } from '../lib/format';
import type { EventItem } from '../types/api';
import { EventCoverImage } from './EventCoverImage';

interface FeaturedEventsStripProps {
  events: EventItem[];
  onSelectEvent: (event: EventItem) => void;
}

function usePrefersReducedMotion(): boolean {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }

    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mediaQuery.matches);

    const handleChange = (event: MediaQueryListEvent) => {
      setPrefersReducedMotion(event.matches);
    };

    mediaQuery.addEventListener('change', handleChange);
    return () => {
      mediaQuery.removeEventListener('change', handleChange);
    };
  }, []);

  return prefersReducedMotion;
}

export function FeaturedEventsStrip({
  events,
  onSelectEvent,
}: FeaturedEventsStripProps) {
  const [isPointerInside, setIsPointerInside] = useState(false);
  const [isFocusInside, setIsFocusInside] = useState(false);
  const prefersReducedMotion = usePrefersReducedMotion();

  if (events.length === 0) {
    return null;
  }

  const isPaused = isPointerInside || isFocusInside || prefersReducedMotion;
  const repeatCount = Math.max(2, Math.ceil(6 / events.length));
  const repeats = Array.from({ length: repeatCount }, (_, index) => index);

  function handleBlurCapture(event: FocusEvent<HTMLDivElement>): void {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setIsFocusInside(false);
    }
  }

  return (
    <section
      aria-labelledby="featured-events-heading"
      className="space-y-3 overflow-hidden"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2
            id="featured-events-heading"
            className="text-xl font-bold tracking-tight text-slate-900"
          >
            Featured events
          </h2>
          <p className="text-sm text-slate-600">
            {prefersReducedMotion
              ? 'Select any featured event to inspect details and reserve seats.'
              : 'Live discovery reel — hover or focus any card to pause and view details.'}
          </p>
        </div>
      </div>

      {prefersReducedMotion ? (
        <div
          data-testid="featured-strip-static"
          className="grid gap-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          {events.map((item) => (
            <FeaturedCardInteractive
              key={item.id}
              event={item}
              onSelect={() => onSelectEvent(item)}
              fullWidth
            />
          ))}
        </div>
      ) : (
        <div
          data-testid="featured-strip-viewport"
          className="clocki-marquee-viewport overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/70 py-4"
          onMouseEnter={() => setIsPointerInside(true)}
          onMouseLeave={() => setIsPointerInside(false)}
          onFocusCapture={() => setIsFocusInside(true)}
          onBlurCapture={handleBlurCapture}
        >
          <div
            data-testid="featured-strip-track"
            data-paused={isPaused ? 'true' : 'false'}
            className="clocki-marquee-track"
            style={{ animationPlayState: isPaused ? 'paused' : 'running' }}
          >
            <div className="flex shrink-0 gap-4 pr-4">
              {repeats.map((repeatIdx) =>
                events.map((item) =>
                  repeatIdx === 0 ? (
                    <FeaturedCardInteractive
                      key={`primary-${item.id}`}
                      event={item}
                      onSelect={() => onSelectEvent(item)}
                    />
                  ) : (
                    <FeaturedCardClone
                      key={`clone-a-${repeatIdx}-${item.id}`}
                      event={item}
                    />
                  )
                )
              )}
            </div>

            <div className="flex shrink-0 gap-4 pr-4" aria-hidden="true">
              {repeats.map((repeatIdx) =>
                events.map((item) => (
                  <FeaturedCardClone
                    key={`clone-b-${repeatIdx}-${item.id}`}
                    event={item}
                  />
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

interface FeaturedCardInteractiveProps {
  event: EventItem;
  onSelect: () => void;
  fullWidth?: boolean;
}

function FeaturedCardInteractive({
  event,
  onSelect,
  fullWidth = false,
}: FeaturedCardInteractiveProps) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-label={`View featured event ${event.name}`}
      className={`group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-left shadow-sm transition hover:border-[#D4351C]/50 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4351C] ${
        fullWidth ? 'w-full' : 'w-64 shrink-0 sm:w-72'
      }`}
    >
      <FeaturedCardInner event={event} />
    </button>
  );
}

function FeaturedCardClone({ event }: { event: EventItem }) {
  return (
    <div
      aria-hidden="true"
      className="flex w-64 shrink-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-left shadow-sm sm:w-72"
    >
      <FeaturedCardInner event={event} />
    </div>
  );
}

function FeaturedCardInner({ event }: { event: EventItem }) {
  return (
    <>
      <EventCoverImage
        event={event}
        aspectClassName="aspect-video w-full"
        roundedClassName="rounded-t-2xl"
        showFallback
      />
      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center rounded-full bg-[#FEF1EE] px-2.5 py-0.5 text-xs font-semibold capitalize text-[#B82B15]">
              {event.category}
            </span>
            <span className="text-sm font-bold text-slate-900">
              ${event.ticketPrice.toFixed(2)}
            </span>
          </div>
          <p className="mt-2 truncate text-base font-bold text-slate-900 group-hover:text-[#D4351C]">
            {event.name}
          </p>
          <p className="mt-0.5 truncate text-xs text-slate-600">
            {event.venue} · {formatDateTime(event.dateTime)}
          </p>
        </div>
      </div>
    </>
  );
}
