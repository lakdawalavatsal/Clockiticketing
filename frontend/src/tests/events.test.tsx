import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AppShell } from '../components/AppShell';
import { EventsSection } from '../components/EventsSection';
import { formatDateTime } from '../lib/format';
import type { EventItem } from '../types/api';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const SAMPLE_EVENTS: EventItem[] = [
  {
    id: 1,
    eventCode: 'EVT-101',
    name: 'Summer Rock Concert',
    venue: 'Main Arena',
    category: 'concert',
    dateTime: '2027-06-15T18:00:00.000Z',
    ticketPrice: 75,
    seatsAvailable: 120,
  },
  {
    id: 2,
    eventCode: 'EVT-102',
    name: 'Indie Synth Night',
    venue: 'Club Echo',
    category: 'indie-electronic',
    dateTime: '2027-07-10T20:00:00.000Z',
    ticketPrice: 40,
    seatsAvailable: 0,
  },
];

const MAPPED_EVENTS: EventItem[] = [
  {
    id: 1,
    eventCode: 'EVT-ROCK-1',
    name: 'Summer Rock Concert',
    venue: 'Main Arena',
    category: 'concert',
    dateTime: '2027-06-15T12:30:00.000Z',
    ticketPrice: 75,
    seatsAvailable: 10,
  },
  {
    id: 2,
    eventCode: 'EVT-TECH-2',
    name: 'Global Tech Summit',
    venue: 'City Hall',
    category: 'conference',
    dateTime: '2027-07-20T04:30:00.000Z',
    ticketPrice: 110,
    seatsAvailable: 40,
  },
  {
    id: 3,
    eventCode: 'EVT-JAZZ-3',
    name: 'Midnight Jazz Night',
    venue: 'Blue Note Club',
    category: 'jazz',
    dateTime: '2027-08-10T14:30:00.000Z',
    ticketPrice: 45,
    seatsAvailable: 5,
  },
];

function getUpcomingRegion(): HTMLElement {
  return screen.getByRole('region', { name: 'Upcoming Events' });
}

describe('EventsSection', () => {
  it('shows a loading indicator, sends Bearer auth to GET /api/events, and renders event cards', async () => {
    let resolveFetch!: (value: Response) => void;
    const pendingFetch = new Promise<Response>((resolve) => {
      resolveFetch = resolve;
    });
    const fetchMock = vi.fn().mockReturnValueOnce(pendingFetch);
    vi.stubGlobal('fetch', fetchMock);

    render(<EventsSection token="test-user-token" />);

    expect(screen.getByRole('status')).toHaveTextContent('Loading upcoming events...');

    resolveFetch(jsonResponse({ events: SAMPLE_EVENTS }, 200));

    await waitFor(() => {
      expect(within(getUpcomingRegion()).getByText('Summer Rock Concert')).toBeInTheDocument();
    });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/events',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({
          Authorization: 'Bearer test-user-token',
        }),
      })
    );

    const upcoming = within(getUpcomingRegion());
    expect(upcoming.getByText('EVT-101')).toBeInTheDocument();
    expect(upcoming.getByText('Main Arena')).toBeInTheDocument();
    expect(upcoming.getByText('$75.00')).toBeInTheDocument();
    expect(upcoming.getByText('120 seats available')).toBeInTheDocument();
    expect(upcoming.getByText('indie-electronic')).toBeInTheDocument();
    expect(upcoming.getByText('Sold out')).toBeInTheDocument();
  });

  it('reveals an accessible search popover on click/focus, closes cleanly, and submits filters to GET /api/events/search', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ events: SAMPLE_EVENTS }, 200))
      .mockResolvedValueOnce(jsonResponse({ events: [SAMPLE_EVENTS[1]] }, 200));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<EventsSection token="test-user-token" />);

    await waitFor(() => {
      expect(within(getUpcomingRegion()).getByText('Summer Rock Concert')).toBeInTheDocument();
    });

    const searchInput = screen.getByLabelText('Search events');
    expect(searchInput).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('region', { name: 'Search filters' })).not.toBeInTheDocument();

    await user.click(searchInput);
    expect(searchInput).toHaveAttribute('aria-expanded', 'true');
    const filterPanel = screen.getByRole('region', { name: 'Search filters' });
    expect(within(filterPanel).getByLabelText('Event Name')).toBeInTheDocument();
    expect(within(filterPanel).getByLabelText('Venue')).toBeInTheDocument();
    expect(within(filterPanel).getByLabelText('Category')).toBeInTheDocument();
    expect(within(filterPanel).getByLabelText('Start Date')).toBeInTheDocument();
    expect(within(filterPanel).getByLabelText('End Date')).toBeInTheDocument();
    expect(within(filterPanel).getByLabelText('Min Price')).toBeInTheDocument();
    expect(within(filterPanel).getByLabelText('Max Price')).toBeInTheDocument();

    await user.click(within(filterPanel).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('region', { name: 'Search filters' })).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await user.click(searchInput);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('region', { name: 'Search filters' })).not.toBeInTheDocument();

    await user.click(searchInput);
    const activePanel = screen.getByRole('region', { name: 'Search filters' });
    await user.type(within(activePanel).getByLabelText('Event Name'), 'Synth');
    await user.type(within(activePanel).getByLabelText('Venue'), 'Club');
    await user.type(within(activePanel).getByLabelText('Category'), 'indie-electronic');
    await user.type(within(activePanel).getByLabelText('Start Date'), '2027-07-01');
    await user.type(within(activePanel).getByLabelText('End Date'), '2027-07-31');
    await user.type(within(activePanel).getByLabelText('Min Price'), '30');
    await user.click(within(activePanel).getByRole('button', { name: 'Search' }));

    await waitFor(() => {
      expect(
        within(getUpcomingRegion()).queryByText('Summer Rock Concert')
      ).not.toBeInTheDocument();
    });

    expect(screen.queryByRole('region', { name: 'Search filters' })).not.toBeInTheDocument();
    expect(within(getUpcomingRegion()).getByText('Indie Synth Night')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/events/search?name=Synth&venue=Club&category=indie-electronic&startDate=2027-07-01&endDate=2027-07-31&minPrice=30',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({
          Authorization: 'Bearer test-user-token',
        }),
      })
    );
  });

  it('clears all filters and reloads GET /api/events when Clear filters is clicked', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ events: SAMPLE_EVENTS }, 200))
      .mockResolvedValueOnce(jsonResponse({ events: [SAMPLE_EVENTS[0]] }, 200))
      .mockResolvedValueOnce(jsonResponse({ events: SAMPLE_EVENTS }, 200));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<EventsSection token="test-user-token" />);

    await waitFor(() => {
      expect(within(getUpcomingRegion()).getByText('Indie Synth Night')).toBeInTheDocument();
    });

    await user.click(screen.getByLabelText('Search events'));
    await user.type(screen.getByLabelText('Event Name'), 'Rock');
    await user.click(screen.getByRole('button', { name: 'Search' }));

    await waitFor(() => {
      expect(
        within(getUpcomingRegion()).queryByText('Indie Synth Night')
      ).not.toBeInTheDocument();
    });

    await user.click(screen.getByLabelText('Search events'));
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));

    await waitFor(() => {
      expect(within(getUpcomingRegion()).getByText('Indie Synth Night')).toBeInTheDocument();
    });

    expect(screen.getByLabelText('Search events')).toHaveValue('');
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      '/api/events',
      expect.objectContaining({ method: 'GET' })
    );
  });

  it('shows an empty state when search finds no events and an alert when the API returns an error', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ events: SAMPLE_EVENTS }, 200))
      .mockResolvedValueOnce(jsonResponse({ events: [] }, 200))
      .mockResolvedValueOnce(
        jsonResponse({ error: 'minPrice and maxPrice must be non-negative numbers' }, 400)
      );
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<EventsSection token="test-user-token" />);

    await waitFor(() => {
      expect(within(getUpcomingRegion()).getByText('Summer Rock Concert')).toBeInTheDocument();
    });

    await user.click(screen.getByLabelText('Search events'));
    await user.type(screen.getByLabelText('Event Name'), 'Nonexistent');
    await user.click(screen.getByRole('button', { name: 'Search' }));

    await waitFor(() => {
      expect(screen.getByText('No events match your current filters.')).toBeInTheDocument();
    });

    await user.click(screen.getByLabelText('Search events'));
    await user.type(screen.getByLabelText('Min Price'), '-5');
    await user.click(screen.getByRole('button', { name: 'Search' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'minPrice and maxPrice must be non-negative numbers'
      );
    });
  });

  it('opens an accessible Event Details dialog when selecting a card and lets users start booking from it', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ events: MAPPED_EVENTS }, 200))
      .mockResolvedValueOnce(
        jsonResponse(
          {
            booking: {
              id: 55,
              userId: 1,
              eventId: 2,
              tickets: 3,
              unitPrice: 110,
              totalPrice: 330,
              status: 'confirmed',
              bookedAt: '2026-12-12T10:00:00.000Z',
            },
            event: {
              ...MAPPED_EVENTS[1],
              seatsAvailable: 37,
            },
          },
          201
        )
      );
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<EventsSection token="test-user-token" />);

    await waitFor(() => {
      expect(within(getUpcomingRegion()).getByText('Global Tech Summit')).toBeInTheDocument();
    });

    const detailsTrigger = within(getUpcomingRegion()).getByRole('button', {
      name: 'View details for Global Tech Summit',
    });
    await user.click(detailsTrigger);

    const detailsDialog = screen.getByRole('dialog', { name: 'Global Tech Summit' });
    expect(detailsDialog).toHaveAttribute('aria-modal', 'true');
    expect(within(detailsDialog).getByRole('img')).toHaveAttribute(
      'src',
      '/event-covers/evt-tech-2.jpg'
    );
    expect(within(detailsDialog).getByText('City Hall')).toBeInTheDocument();
    expect(within(detailsDialog).getByText('$110.00')).toBeInTheDocument();
    expect(within(detailsDialog).getByText('40 seats available')).toBeInTheDocument();
    expect(within(detailsDialog).getByText('conference')).toBeInTheDocument();

    const detailsTicketsInput = within(detailsDialog).getByLabelText(
      'Tickets for Global Tech Summit'
    );
    await user.clear(detailsTicketsInput);
    await user.type(detailsTicketsInput, '3');
    await user.click(within(detailsDialog).getByRole('button', { name: 'Book' }));

    expect(screen.queryByRole('dialog', { name: 'Global Tech Summit' })).not.toBeInTheDocument();
    const reviewDialog = screen.getByRole('dialog', { name: 'Review your booking' });
    expect(within(reviewDialog).getByText('$330.00')).toBeInTheDocument();

    await user.click(within(reviewDialog).getByRole('button', { name: 'Confirm booking' }));

    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: 'Booking confirmed' })).toBeInTheDocument();
    });

    expect(within(getUpcomingRegion()).getByText('37 seats available')).toBeInTheDocument();
  });

  it('pauses the Featured events marquee on hover and keyboard focus and renders static layout under prefers-reduced-motion', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ events: MAPPED_EVENTS }, 200))
      .mockResolvedValueOnce(jsonResponse({ events: MAPPED_EVENTS }, 200));
    vi.stubGlobal('fetch', fetchMock);

    const matchMediaOriginal = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    try {
      const user = userEvent.setup();
      const view = render(<EventsSection token="test-user-token" />);

      await waitFor(() => {
        expect(screen.getByTestId('featured-strip-track')).toBeInTheDocument();
      });

      const viewport = screen.getByTestId('featured-strip-viewport');
      const track = screen.getByTestId('featured-strip-track');
      expect(viewport).toHaveClass('overflow-hidden');
      expect(track).toHaveAttribute('data-paused', 'false');
      expect(track).toHaveStyle({ animationPlayState: 'running' });

      await user.hover(viewport);
      expect(track).toHaveAttribute('data-paused', 'true');
      expect(track).toHaveStyle({ animationPlayState: 'paused' });

      await user.unhover(viewport);
      expect(track).toHaveAttribute('data-paused', 'false');

      const featuredCard = screen.getByRole('button', {
        name: 'View featured event Summer Rock Concert',
      });
      fireEvent.focus(featuredCard);
      expect(track).toHaveAttribute('data-paused', 'true');

      fireEvent.blur(featuredCard, { relatedTarget: document.body });
      expect(track).toHaveAttribute('data-paused', 'false');

      view.unmount();

      window.matchMedia = vi.fn().mockImplementation((query: string) => ({
        matches: query === '(prefers-reduced-motion: reduce)',
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }));

      render(<EventsSection token="test-user-token" />);

      await waitFor(() => {
        expect(screen.getByTestId('featured-strip-static')).toBeInTheDocument();
      });
      expect(screen.queryByTestId('featured-strip-track')).not.toBeInTheDocument();

      await user.click(
        screen.getByRole('button', { name: 'View featured event Midnight Jazz Night' })
      );
      expect(screen.getByRole('dialog', { name: 'Midnight Jazz Night' })).toBeInTheDocument();
    } finally {
      window.matchMedia = matchMediaOriginal;
    }
  });

  it('opens an accessible review dialog without calling the API and closes cleanly on Go back', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ events: [SAMPLE_EVENTS[0]] }, 200));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<EventsSection token="test-user-token" />);

    await waitFor(() => {
      expect(within(getUpcomingRegion()).getByText('Summer Rock Concert')).toBeInTheDocument();
    });

    const upcoming = within(getUpcomingRegion());
    const ticketsInput = upcoming.getByLabelText('Tickets for Summer Rock Concert');
    await user.clear(ticketsInput);
    await user.type(ticketsInput, '2');

    const bookButton = upcoming.getByRole('button', { name: 'Book' });
    await user.click(bookButton);

    expect(fetchMock).toHaveBeenCalledTimes(1);

    const dialog = screen.getByRole('dialog', { name: 'Review your booking' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(within(dialog).getByText(/Summer Rock Concert/)).toBeInTheDocument();
    expect(within(dialog).getByText('Main Arena')).toBeInTheDocument();
    expect(
      within(dialog).getByText(formatDateTime(SAMPLE_EVENTS[0].dateTime))
    ).toBeInTheDocument();
    expect(within(dialog).getByText('2')).toBeInTheDocument();
    expect(within(dialog).getByText('$75.00')).toBeInTheDocument();
    expect(within(dialog).getByText('$150.00')).toBeInTheDocument();
    expect(within(dialog).getByText('120 seats remaining')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Confirm booking' })).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Go back' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(upcoming.getByText('120 seats available')).toBeInTheDocument();
    expect(bookButton).toHaveFocus();
  });

  it('submits once on Confirm booking, shows pending state, renders confirmation receipt, and navigates to My Bookings', async () => {
    let resolveBook!: (value: Response) => void;
    const pendingBook = new Promise<Response>((resolve) => {
      resolveBook = resolve;
    });

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ events: [SAMPLE_EVENTS[0]] }, 200))
      .mockReturnValueOnce(pendingBook)
      .mockResolvedValueOnce(jsonResponse({ bookings: [] }, 200));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(
      <AppShell
        user={{ id: 1, name: 'Alice', email: 'alice@example.com', role: 'user' }}
        token="test-user-token"
        onLogout={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(within(getUpcomingRegion()).getByText('Summer Rock Concert')).toBeInTheDocument();
    });

    const upcoming = within(getUpcomingRegion());
    const ticketsInput = upcoming.getByLabelText('Tickets for Summer Rock Concert');
    await user.clear(ticketsInput);
    await user.type(ticketsInput, '2');
    await user.click(upcoming.getByRole('button', { name: 'Book' }));

    const dialog = screen.getByRole('dialog', { name: 'Review your booking' });
    const confirmButton = within(dialog).getByRole('button', { name: 'Confirm booking' });
    await user.click(confirmButton);

    const pendingButton = within(dialog).getByRole('button', { name: 'Confirming booking...' });
    expect(pendingButton).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: 'Go back' })).toBeDisabled();

    await user.click(pendingButton);
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);

    resolveBook(
      jsonResponse(
        {
          booking: {
            id: 10,
            userId: 1,
            eventId: 1,
            tickets: 2,
            unitPrice: 75,
            totalPrice: 150,
            status: 'confirmed',
            bookedAt: '2026-12-11T15:00:00.000Z',
          },
          event: {
            ...SAMPLE_EVENTS[0],
            seatsAvailable: 118,
          },
        },
        201
      )
    );

    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: 'Booking confirmed' })).toBeInTheDocument();
    });

    expect(upcoming.getByText('118 seats available')).toBeInTheDocument();
    const receiptDialog = screen.getByRole('dialog', { name: 'Booking confirmed' });
    expect(within(receiptDialog).getByText('#10')).toBeInTheDocument();
    expect(within(receiptDialog).getByText('confirmed')).toBeInTheDocument();
    expect(within(receiptDialog).getByText(/Summer Rock Concert/)).toBeInTheDocument();
    expect(within(receiptDialog).getByText('2')).toBeInTheDocument();
    expect(within(receiptDialog).getByText('$150.00')).toBeInTheDocument();

    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/events/1/book',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: 'Bearer test-user-token',
          'Content-Type': 'application/json',
        }),
        body: JSON.stringify({ tickets: 2 }),
      })
    );

    await user.click(within(receiptDialog).getByRole('button', { name: 'Open My Bookings' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'My Bookings' })).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      '/api/bookings/me',
      expect.objectContaining({ method: 'GET' })
    );
  });

  it('shows accessible API and network errors in the review dialog and supports safe retry', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ events: [SAMPLE_EVENTS[0]] }, 200))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(jsonResponse({ error: 'Not enough seats available' }, 400))
      .mockResolvedValueOnce(
        jsonResponse(
          {
            booking: {
              id: 22,
              userId: 1,
              eventId: 1,
              tickets: 2,
              unitPrice: 75,
              totalPrice: 150,
              status: 'confirmed',
              bookedAt: '2026-12-11T15:05:00.000Z',
            },
            event: {
              ...SAMPLE_EVENTS[0],
              seatsAvailable: 118,
            },
          },
          201
        )
      );
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<EventsSection token="test-user-token" />);

    await waitFor(() => {
      expect(within(getUpcomingRegion()).getByText('Summer Rock Concert')).toBeInTheDocument();
    });

    const upcoming = within(getUpcomingRegion());
    const ticketsInput = upcoming.getByLabelText('Tickets for Summer Rock Concert');
    await user.clear(ticketsInput);
    await user.type(ticketsInput, '2');
    await user.click(upcoming.getByRole('button', { name: 'Book' }));

    const dialog = screen.getByRole('dialog', { name: 'Review your booking' });
    await user.click(within(dialog).getByRole('button', { name: 'Confirm booking' }));

    await waitFor(() => {
      expect(within(dialog).getByRole('alert')).toHaveTextContent('Failed to fetch');
    });
    expect(upcoming.getByText('120 seats available')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Confirm booking' }));

    await waitFor(() => {
      expect(within(dialog).getByRole('alert')).toHaveTextContent('Not enough seats available');
    });
    expect(upcoming.getByText('120 seats available')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Confirm booking' }));

    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: 'Booking confirmed' })).toBeInTheDocument();
    });
    expect(upcoming.getByText('118 seats available')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('keeps sold-out and started events unbookable and rejects invalid quantities before opening review', async () => {
    const pastEvent: EventItem = {
      id: 3,
      eventCode: 'EVT-PAST',
      name: 'Past Gala',
      venue: 'Old Hall',
      category: 'theatre',
      dateTime: '2020-01-01T18:00:00.000Z',
      ticketPrice: 90,
      seatsAvailable: 25,
    };

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({ events: [SAMPLE_EVENTS[0], SAMPLE_EVENTS[1], pastEvent] }, 200)
      );
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<EventsSection token="test-user-token" />);

    await waitFor(() => {
      expect(within(getUpcomingRegion()).getByText('Past Gala')).toBeInTheDocument();
    });

    const upcoming = within(getUpcomingRegion());
    const bookButtons = upcoming.getAllByRole('button', { name: 'Book' });
    expect(bookButtons[0]).toBeEnabled();
    expect(bookButtons[1]).toBeDisabled();
    expect(bookButtons[2]).toBeDisabled();
    expect(upcoming.getByLabelText('Tickets for Indie Synth Night')).toBeDisabled();
    expect(upcoming.getByLabelText('Tickets for Past Gala')).toBeDisabled();

    const firstInput = upcoming.getByLabelText('Tickets for Summer Rock Concert');
    await user.clear(firstInput);
    await user.type(firstInput, '0');
    await user.click(bookButtons[0]);

    expect(upcoming.getByRole('alert')).toHaveTextContent(
      'Tickets must be a positive whole number'
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('displays the three supplied posters in a separate Featured Posters section without attaching them to unmapped event cards', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ events: SAMPLE_EVENTS }, 200));
    vi.stubGlobal('fetch', fetchMock);

    render(<EventsSection token="test-user-token" />);

    await waitFor(() => {
      expect(within(getUpcomingRegion()).getByText('Summer Rock Concert')).toBeInTheDocument();
    });

    const eventCard = within(getUpcomingRegion())
      .getByText('Summer Rock Concert')
      .closest('article');
    expect(eventCard).not.toBeNull();
    expect(within(eventCard!).queryByRole('img')).not.toBeInTheDocument();

    const postersSection = screen
      .getByRole('heading', { name: 'Featured Posters' })
      .closest('section');
    expect(postersSection).not.toBeNull();

    const scoped = within(postersSection!);
    expect(scoped.getByText('Karan Aujla — P-Pop Culture India Tour')).toBeInTheDocument();
    expect(scoped.getByText('Samay Raina Live')).toBeInTheDocument();
    expect(scoped.getByText('EETHA')).toBeInTheDocument();

    const posterImages = scoped.getAllByRole('img');
    expect(posterImages).toHaveLength(3);
    expect(posterImages[0]).toHaveAttribute('src', '/posters/karan-aujla-ppop-culture.jpeg');
    expect(posterImages[1]).toHaveAttribute('src', '/posters/samay-raina-live.jpeg');
    expect(posterImages[2]).toHaveAttribute('src', '/posters/eetha.jpg');

    for (const img of posterImages) {
      expect(img).toHaveClass('object-cover', 'rounded-t-2xl');
    }
  });

  it('renders mapped AI cover images on EVT-ROCK-1, EVT-TECH-2, and EVT-JAZZ-3 cards and hides broken images cleanly', async () => {
    const eventsWithUnmapped: EventItem[] = [
      ...MAPPED_EVENTS,
      {
        id: 4,
        eventCode: 'EVT-CUSTOM-4',
        name: 'Unmapped Community Meetup',
        venue: 'Civic Center',
        category: 'community',
        dateTime: '2027-09-01T18:00:00.000Z',
        ticketPrice: 15,
        seatsAvailable: 30,
      },
    ];

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ events: eventsWithUnmapped }, 200));
    vi.stubGlobal('fetch', fetchMock);

    render(<EventsSection token="test-user-token" />);

    await waitFor(() => {
      expect(within(getUpcomingRegion()).getByText('Summer Rock Concert')).toBeInTheDocument();
    });

    const upcoming = within(getUpcomingRegion());
    const rockCard = upcoming.getByText('Summer Rock Concert').closest('article')!;
    const techCard = upcoming.getByText('Global Tech Summit').closest('article')!;
    const jazzCard = upcoming.getByText('Midnight Jazz Night').closest('article')!;
    const unmappedCard = upcoming.getByText('Unmapped Community Meetup').closest('article')!;

    const rockImg = within(rockCard).getByRole('img', {
      name: 'Summer Rock Concert outdoor stage with live band and crowd',
    });
    expect(rockImg).toHaveAttribute('src', '/event-covers/evt-rock-1.jpg');
    expect(rockImg).toHaveClass('object-cover', 'rounded-t-2xl');

    const techImg = within(techCard).getByRole('img', {
      name: 'Global Tech Summit speakers and attendees in a modern auditorium',
    });
    expect(techImg).toHaveAttribute('src', '/event-covers/evt-tech-2.jpg');
    expect(techImg).toHaveClass('object-cover', 'rounded-t-2xl');

    const jazzImg = within(jazzCard).getByRole('img', {
      name: 'Midnight Jazz Night musicians performing in a candle-lit jazz club',
    });
    expect(jazzImg).toHaveAttribute('src', '/event-covers/evt-jazz-3.jpg');
    expect(jazzImg).toHaveClass('object-cover', 'rounded-t-2xl');

    expect(within(unmappedCard).queryByRole('img')).not.toBeInTheDocument();

    fireEvent.error(rockImg);
    expect(within(rockCard).queryByRole('img')).not.toBeInTheDocument();
    expect(within(rockCard).getByText('Summer Rock Concert')).toBeInTheDocument();
    expect(within(rockCard).getByRole('button', { name: 'Book' })).toBeEnabled();
  });

  it('opens the search panel on keyboard focus, closes on outside click, and submits with Enter', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ events: SAMPLE_EVENTS }, 200))
      .mockResolvedValueOnce(jsonResponse({ events: [SAMPLE_EVENTS[0]] }, 200));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<EventsSection token="test-user-token" />);

    await waitFor(() => {
      expect(within(getUpcomingRegion()).getByText('Summer Rock Concert')).toBeInTheDocument();
    });

    const searchInput = screen.getByLabelText('Search events');
    await user.tab();
    expect(searchInput).toHaveFocus();
    expect(searchInput).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('region', { name: 'Search filters' })).toBeInTheDocument();

    await user.click(screen.getByRole('heading', { name: 'Upcoming Events' }));
    expect(screen.queryByRole('region', { name: 'Search filters' })).not.toBeInTheDocument();
    expect(searchInput).toHaveAttribute('aria-expanded', 'false');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fireEvent.focus(searchInput);
    expect(screen.getByRole('region', { name: 'Search filters' })).toBeInTheDocument();

    await user.type(searchInput, 'Rock{Enter}');

    await waitFor(() => {
      expect(
        within(getUpcomingRegion()).queryByText('Indie Synth Night')
      ).not.toBeInTheDocument();
    });

    expect(screen.queryByRole('region', { name: 'Search filters' })).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/events/search?name=Rock',
      expect.objectContaining({ method: 'GET' })
    );
  });

  it('closes the Event Details dialog on Close, Escape, and backdrop click while restoring focus to its opener', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ events: MAPPED_EVENTS }, 200));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<EventsSection token="test-user-token" />);

    await waitFor(() => {
      expect(within(getUpcomingRegion()).getByText('Global Tech Summit')).toBeInTheDocument();
    });

    const opener = within(getUpcomingRegion()).getByRole('button', {
      name: 'View details for Global Tech Summit',
    });

    // Close button
    await user.click(opener);
    let detailsDialog = screen.getByRole('dialog', { name: 'Global Tech Summit' });
    await user.click(within(detailsDialog).getByRole('button', { name: 'Close event details' }));
    expect(screen.queryByRole('dialog', { name: 'Global Tech Summit' })).not.toBeInTheDocument();
    expect(opener).toHaveFocus();

    // Escape key
    await user.click(opener);
    expect(screen.getByRole('dialog', { name: 'Global Tech Summit' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Global Tech Summit' })).not.toBeInTheDocument();
    expect(opener).toHaveFocus();

    // Backdrop click
    await user.click(opener);
    detailsDialog = screen.getByRole('dialog', { name: 'Global Tech Summit' });
    await user.click(detailsDialog.parentElement!);
    expect(screen.queryByRole('dialog', { name: 'Global Tech Summit' })).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it('keeps featured marquee duplicate cards aria-hidden and non-focusable and opens details when clicking an animated card', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ events: MAPPED_EVENTS }, 200));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<EventsSection token="test-user-token" />);

    await waitFor(() => {
      expect(screen.getByTestId('featured-strip-track')).toBeInTheDocument();
    });

    const track = screen.getByTestId('featured-strip-track');
    expect(track).toHaveAttribute('data-paused', 'false');

    const interactiveButtons = within(track).getAllByRole('button');
    expect(interactiveButtons).toHaveLength(MAPPED_EVENTS.length);

    const firstHalf = track.children[0] as HTMLElement;
    const secondHalf = track.children[1] as HTMLElement;
    expect(secondHalf).toHaveAttribute('aria-hidden', 'true');
    expect(
      secondHalf.querySelectorAll(
        'button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      )
    ).toHaveLength(0);

    const hiddenFirstHalfClones = firstHalf.querySelectorAll('[aria-hidden="true"]');
    expect(hiddenFirstHalfClones.length).toBeGreaterThan(0);
    for (const clone of hiddenFirstHalfClones) {
      expect(
        clone.querySelectorAll(
          'button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        )
      ).toHaveLength(0);
    }

    await user.click(
      screen.getByRole('button', { name: 'View featured event Summer Rock Concert' })
    );
    expect(screen.getByRole('dialog', { name: 'Summer Rock Concert' })).toBeInTheDocument();
  });

  it('shows the branded fallback when a cover image is missing or fails to load', async () => {
    const unmappedEvent: EventItem = {
      ...SAMPLE_EVENTS[0],
      id: 98,
      eventCode: 'EVT-UNMAPPED-98',
      name: 'Unmapped Acoustic Night',
    };
    const mappedRock: EventItem = { ...MAPPED_EVENTS[0], id: 99 };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ events: [unmappedEvent, mappedRock] }, 200));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<EventsSection token="test-user-token" />);

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'View featured event Unmapped Acoustic Night' })
      ).toBeInTheDocument();
    });

    // Missing cover for unmapped EVT-UNMAPPED-98 renders branded fallback in Featured strip & Event Details
    const unmappedFeaturedBtn = screen.getByRole('button', {
      name: 'View featured event Unmapped Acoustic Night',
    });
    expect(within(unmappedFeaturedBtn).queryByRole('img')).not.toBeInTheDocument();
    expect(within(unmappedFeaturedBtn).getByText('clockiticketing featured')).toBeInTheDocument();

    await user.click(unmappedFeaturedBtn);
    const unmappedDetailsDialog = screen.getByRole('dialog', { name: 'Unmapped Acoustic Night' });
    expect(within(unmappedDetailsDialog).queryByRole('img')).not.toBeInTheDocument();
    expect(within(unmappedDetailsDialog).getByText('clockiticketing featured')).toBeInTheDocument();
    await user.keyboard('{Escape}');

    // Failed cover image for mapped EVT-ROCK-1 swaps to branded fallback inside Event Details
    const upcoming = within(getUpcomingRegion());
    const mappedCard = upcoming.getByText('EVT-ROCK-1').closest('article')!;
    await user.click(
      within(mappedCard).getByRole('button', { name: 'View details for Summer Rock Concert' })
    );

    const mappedDetailsDialog = screen.getByRole('dialog', { name: 'Summer Rock Concert' });
    const dialogImg = within(mappedDetailsDialog).getByRole('img', {
      name: 'Summer Rock Concert outdoor stage with live band and crowd',
    });
    fireEvent.error(dialogImg);

    expect(within(mappedDetailsDialog).queryByRole('img')).not.toBeInTheDocument();
    expect(within(mappedDetailsDialog).getByText('clockiticketing featured')).toBeInTheDocument();
  });

  it('uses a shortened search placeholder on narrow mobile screens while preserving the accessible label', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ events: SAMPLE_EVENTS }, 200))
      .mockResolvedValueOnce(jsonResponse({ events: SAMPLE_EVENTS }, 200));
    vi.stubGlobal('fetch', fetchMock);

    const originalMatchMedia = window.matchMedia;
    try {
      window.matchMedia = vi.fn().mockImplementation((query: string) => ({
        matches: query === '(max-width: 639px)',
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }));

      const mobileView = render(<EventsSection token="test-user-token" />);

      await waitFor(() => {
        expect(within(getUpcomingRegion()).getByText('Summer Rock Concert')).toBeInTheDocument();
      });

      const mobileInput = screen.getByLabelText('Search events');
      expect(mobileInput).toHaveAttribute('placeholder', 'Search events...');
      expect(mobileInput).toHaveClass('min-w-0');

      mobileView.unmount();

      window.matchMedia = vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }));

      render(<EventsSection token="test-user-token" />);

      await waitFor(() => {
        expect(within(getUpcomingRegion()).getByText('Summer Rock Concert')).toBeInTheDocument();
      });

      const desktopInput = screen.getByLabelText('Search events');
      expect(desktopInput).toHaveAttribute(
        'placeholder',
        'Search events by name, venue, category, date, or price...'
      );
    } finally {
      window.matchMedia = originalMatchMedia;
    }
  });
});
