import { useEffect, useState } from 'react';
import { getEventCover } from '../lib/eventCovers';
import type { EventItem } from '../types/api';

interface EventCoverImageProps {
  event: Pick<EventItem, 'eventCode' | 'name' | 'category'>;
  aspectClassName?: string;
  roundedClassName?: string;
  showFallback?: boolean;
}

export function EventCoverImage({
  event,
  aspectClassName = 'aspect-video w-full',
  roundedClassName = 'rounded-t-2xl',
  showFallback = false,
}: EventCoverImageProps) {
  const cover = getEventCover(event);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [cover?.src]);

  if (cover && !hasError) {
    return (
      <div className={`overflow-hidden bg-slate-900 ${aspectClassName} ${roundedClassName}`}>
        <img
          src={cover.src}
          alt={cover.alt}
          onError={() => setHasError(true)}
          className={`h-full w-full object-cover ${roundedClassName}`}
        />
      </div>
    );
  }

  if (!showFallback) {
    return null;
  }

  return (
    <div
      className={`flex flex-col justify-between overflow-hidden bg-gradient-to-br from-[#FEF1EE] via-white to-slate-100 p-4 ring-1 ring-inset ring-slate-200/70 ${aspectClassName} ${roundedClassName}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center rounded-full bg-[#D4351C] px-2.5 py-0.5 text-[11px] font-semibold capitalize text-white">
          {event.category}
        </span>
        <span className="font-mono text-xs font-medium text-slate-500">
          {event.eventCode}
        </span>
      </div>
      <div className="flex items-center gap-2 text-xs font-semibold text-[#B82B15]">
        <span className="inline-block h-2 w-2 rounded-full bg-[#D4351C]" aria-hidden="true" />
        <span className="lowercase">clockiticketing featured</span>
      </div>
    </div>
  );
}
