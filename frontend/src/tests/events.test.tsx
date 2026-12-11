import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { EventsSection } from '../components/EventsSection';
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
      expect(screen.getByText('Summer Rock Concert')).toBeInTheDocument();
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

    expect(screen.getByText('EVT-101')).toBeInTheDocument();
    expect(screen.getByText('Main Arena')).toBeInTheDocument();
    expect(screen.getByText('$75.00')).toBeInTheDocument();
    expect(screen.getByText('120 seats available')).toBeInTheDocument();
    expect(screen.getByText('indie-electronic')).toBeInTheDocument();
    expect(screen.getByText('Sold out')).toBeInTheDocument();
  });

  it('submits filters to GET /api/events/search with arbitrary categories and omits blank fields', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ events: SAMPLE_EVENTS }, 200))
      .mockResolvedValueOnce(jsonResponse({ events: [SAMPLE_EVENTS[1]] }, 200));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<EventsSection token="test-user-token" />);

    await waitFor(() => {
      expect(screen.getByText('Summer Rock Concert')).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText('Event Name'), 'Synth');
    await user.type(screen.getByLabelText('Venue'), 'Club');
    await user.type(screen.getByLabelText('Category'), 'indie-electronic');
    await user.type(screen.getByLabelText('Start Date'), '2027-07-01');
    await user.type(screen.getByLabelText('End Date'), '2027-07-31');
    await user.type(screen.getByLabelText('Min Price'), '30');
    await user.click(screen.getByRole('button', { name: 'Search' }));

    await waitFor(() => {
      expect(screen.queryByText('Summer Rock Concert')).not.toBeInTheDocument();
    });

    expect(screen.getByText('Indie Synth Night')).toBeInTheDocument();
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
      expect(screen.getByText('Indie Synth Night')).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText('Event Name'), 'Rock');
    await user.click(screen.getByRole('button', { name: 'Search' }));

    await waitFor(() => {
      expect(screen.queryByText('Indie Synth Night')).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));

    await waitFor(() => {
      expect(screen.getByText('Indie Synth Night')).toBeInTheDocument();
    });

    expect(screen.getByLabelText('Event Name')).toHaveValue('');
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
      expect(screen.getByText('Summer Rock Concert')).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText('Event Name'), 'Nonexistent');
    await user.click(screen.getByRole('button', { name: 'Search' }));

    await waitFor(() => {
      expect(screen.getByText('No events match your current filters.')).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText('Min Price'), '-5');
    await user.click(screen.getByRole('button', { name: 'Search' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'minPrice and maxPrice must be non-negative numbers'
      );
    });
  });

  it('books tickets from an event card and updates seats available from the API response', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ events: [SAMPLE_EVENTS[0]] }, 200))
      .mockResolvedValueOnce(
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
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<EventsSection token="test-user-token" />);

    await waitFor(() => {
      expect(screen.getByText('Summer Rock Concert')).toBeInTheDocument();
    });

    const ticketsInput = screen.getByLabelText('Tickets for Summer Rock Concert');
    await user.clear(ticketsInput);
    await user.type(ticketsInput, '2');
    await user.click(screen.getByRole('button', { name: 'Book' }));

    await waitFor(() => {
      expect(screen.getByText('118 seats available')).toBeInTheDocument();
    });

    expect(screen.getByRole('status')).toHaveTextContent('Booked 2 ticket(s) — Total $150.00');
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
  });

  it('disables Book on sold-out and started events and shows booking errors without mutating seats', async () => {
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
      )
      .mockResolvedValueOnce(jsonResponse({ error: 'Not enough seats available' }, 400));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<EventsSection token="test-user-token" />);

    await waitFor(() => {
      expect(screen.getByText('Past Gala')).toBeInTheDocument();
    });

    const bookButtons = screen.getAllByRole('button', { name: 'Book' });
    expect(bookButtons[0]).toBeEnabled();
    expect(bookButtons[1]).toBeDisabled();
    expect(bookButtons[2]).toBeDisabled();

    const firstInput = screen.getByLabelText('Tickets for Summer Rock Concert');
    await user.clear(firstInput);
    await user.type(firstInput, '0');
    await user.click(bookButtons[0]);

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Tickets must be a positive whole number'
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await user.clear(firstInput);
    await user.type(firstInput, '150');
    await user.click(bookButtons[0]);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Not enough seats available');
    });
    expect(screen.getByText('120 seats available')).toBeInTheDocument();
  });
});
