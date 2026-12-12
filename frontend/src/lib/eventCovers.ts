import type { EventItem } from '../types/api';

export interface EventCoverConfig {
  src: string;
  alt: string;
}

const EVENT_COVERS_BY_CODE: Record<string, EventCoverConfig> = {
  'EVT-ROCK-1': {
    src: '/event-covers/evt-rock-1.jpg',
    alt: 'Summer Rock Concert outdoor stage with live band and crowd',
  },
  'EVT-TECH-2': {
    src: '/event-covers/evt-tech-2.jpg',
    alt: 'Global Tech Summit speakers and attendees in a modern auditorium',
  },
  'EVT-JAZZ-3': {
    src: '/event-covers/evt-jazz-3.jpg',
    alt: 'Midnight Jazz Night musicians performing in a candle-lit jazz club',
  },
};

export function getEventCover(
  event: Pick<EventItem, 'eventCode' | 'name'>
): EventCoverConfig | null {
  const normalizedCode = event.eventCode.trim().toUpperCase();
  const cover = EVENT_COVERS_BY_CODE[normalizedCode];
  if (!cover) {
    return null;
  }

  return {
    src: cover.src,
    alt: cover.alt || `${event.name} cover image`,
  };
}
