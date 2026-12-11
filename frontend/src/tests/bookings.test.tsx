import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { BookingsSection } from '../components/BookingsSection';
import type { BookingWithEvent } from '../types/api';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const UPCOMING_CONFIRMED_BOOKING: BookingWithEvent = {
  id: 10,
  userId: 1,
  eventId: 101,
  tickets: 2,
  unitPrice: 75,
  totalPrice: 150,
  status: 'confirmed',
  bookedAt: '2026-12-11T10:00:00.000Z',
  event: {
    id: 101,
    eventCode: 'EVT-101',
    name: 'Summer Rock Concert',
    venue: 'Main Arena',
    category: 'concert',
    dateTime: '2027-06-15T18:00:00.000Z',
    ticketPrice: 75,
    seatsAvailable: 8,
  },
};

const ALREADY_CANCELLED_BOOKING: BookingWithEvent = {
  id: 11,
  userId: 1,
  eventId: 102,
  tickets: 1,
  unitPrice: 50,
  totalPrice: 50,
  status: 'cancelled',
  bookedAt: '2026-12-10T10:00:00.000Z',
  event: {
    id: 102,
    eventCode: 'EVT-102',
    name: 'Jazz Evening',
    venue: 'Blue Hall',
    category: 'concert',
    dateTime: '2027-07-01T19:00:00.000Z',
    ticketPrice: 50,
    seatsAvailable: 20,
  },
};

const PAST_EVENT_BOOKING: BookingWithEvent = {
  id: 12,
  userId: 1,
  eventId: 103,
  tickets: 3,
  unitPrice: 40,
  totalPrice: 120,
  status: 'confirmed',
  bookedAt: '2020-01-01T10:00:00.000Z',
  event: {
    id: 103,
    eventCode: 'EVT-103',
    name: 'Past Tech Meetup',
    venue: 'City Hall',
    category: 'conference',
    dateTime: '2020-02-01T18:00:00.000Z',
    ticketPrice: 40,
    seatsAvailable: 5,
  },
};

describe('BookingsSection', () => {
  it('loads user bookings from GET /api/bookings/me and only allows cancellation for upcoming confirmed bookings', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      jsonResponse(
        {
          bookings: [
            UPCOMING_CONFIRMED_BOOKING,
            ALREADY_CANCELLED_BOOKING,
            PAST_EVENT_BOOKING,
          ],
        },
        200
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    render(<BookingsSection token="test-user-token" />);

    expect(screen.getByRole('status')).toHaveTextContent('Loading your bookings...');

    await waitFor(() => {
      expect(screen.getByText('Summer Rock Concert')).toBeInTheDocument();
    });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/bookings/me',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({
          Authorization: 'Bearer test-user-token',
        }),
      })
    );

    expect(screen.getByText('Jazz Evening')).toBeInTheDocument();
    expect(screen.getByText('Past Tech Meetup')).toBeInTheDocument();
    expect(screen.getByText('Total: $150.00')).toBeInTheDocument();
    expect(screen.getByText('cancelled')).toBeInTheDocument();
    expect(screen.getByText('This booking has been cancelled.')).toBeInTheDocument();
    expect(
      screen.getByText('Event has already started — cancellation unavailable.')
    ).toBeInTheDocument();

    const cancelButtons = screen.getAllByRole('button', { name: 'Cancel' });
    expect(cancelButtons).toHaveLength(1);
  });

  it('cancels a booking, marks it cancelled, and updates seats available from the API response', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({ bookings: [UPCOMING_CONFIRMED_BOOKING] }, 200)
      )
      .mockResolvedValueOnce(
        jsonResponse(
          {
            booking: {
              ...UPCOMING_CONFIRMED_BOOKING,
              status: 'cancelled',
            },
            event: {
              ...UPCOMING_CONFIRMED_BOOKING.event,
              seatsAvailable: 10,
            },
          },
          200
        )
      );
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<BookingsSection token="test-user-token" />);

    await waitFor(() => {
      expect(screen.getByText('8 seats available')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    await waitFor(() => {
      expect(screen.getByText('10 seats available')).toBeInTheDocument();
    });

    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/bookings/10/cancel',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: 'Bearer test-user-token',
        }),
      })
    );
    expect(screen.getByText('cancelled')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Booking cancelled and seats restored.'
    );
  });

  it('shows an empty message when the user has no bookings and alerts on cancellation errors', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ bookings: [] }, 200))
      .mockResolvedValueOnce(
        jsonResponse({ bookings: [UPCOMING_CONFIRMED_BOOKING] }, 200)
      )
      .mockResolvedValueOnce(
        jsonResponse({ error: 'Cannot cancel a booking after the event has started' }, 400)
      );
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    const firstRender = render(<BookingsSection token="test-user-token" />);

    await waitFor(() => {
      expect(screen.getByText('You have not booked any tickets yet.')).toBeInTheDocument();
    });
    firstRender.unmount();

    render(<BookingsSection token="test-user-token" />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Cannot cancel a booking after the event has started'
      );
    });
    expect(screen.getByText('8 seats available')).toBeInTheDocument();
    expect(screen.getByText('confirmed')).toBeInTheDocument();
  });
});
