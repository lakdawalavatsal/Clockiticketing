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
});
