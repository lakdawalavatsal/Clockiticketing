import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AdminSection } from '../components/AdminSection';
import { AppShell } from '../components/AppShell';
import { fromDateTimeLocalValue, toDateTimeLocalValue } from '../lib/format';
import type { EventItem } from '../types/api';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const SAMPLE_EVENT: EventItem = {
  id: 1,
  eventCode: 'EVT-101',
  name: 'Tech Conference',
  venue: 'City Hall',
  category: 'conference',
  dateTime: '2027-06-15T10:00:00.000Z',
  ticketPrice: 50,
  seatsAvailable: 100,
};

describe('Admin event management', () => {
  it('hides Admin navigation for regular users and renders AdminSection only for admins', async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(async () => jsonResponse({ events: [SAMPLE_EVENT] }, 200));
    vi.stubGlobal('fetch', fetchMock);

    const regularView = render(
      <AppShell
        user={{ id: 2, name: 'Regular User', email: 'user@example.com', role: 'user' }}
        token="user-token"
        onLogout={vi.fn()}
      />
    );
    expect(screen.queryByRole('button', { name: 'Admin' })).not.toBeInTheDocument();
    regularView.unmount();

    const user = userEvent.setup();
    render(
      <AppShell
        user={{ id: 1, name: 'Admin User', email: 'admin@example.com', role: 'admin' }}
        token="admin-token"
        onLogout={vi.fn()}
      />
    );

    const adminTab = screen.getByRole('button', { name: 'Admin' });
    await user.click(adminTab);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Create Event' })).toBeInTheDocument();
    });
    expect(screen.getByText('Tech Conference')).toBeInTheDocument();
  });

  it('converts datetime-local values accurately between browser local time and UTC ISO strings', () => {
    const localInput = '2027-06-15T18:30';
    const expectedUtcIso = new Date(2027, 5, 15, 18, 30, 0).toISOString();

    expect(fromDateTimeLocalValue(localInput)).toBe(expectedUtcIso);
    expect(toDateTimeLocalValue(expectedUtcIso)).toBe(localInput);
    expect(fromDateTimeLocalValue('')).toBeNull();
  });

  it('validates event input, creates an event, and shows duplicate-code API errors', async () => {
    const expectedUtcIso = new Date(2027, 6, 20, 19, 15, 0).toISOString();
    const createdEvent: EventItem = {
      id: 2,
      eventCode: 'EVT-202',
      name: 'Summer Jazz',
      venue: 'Blue Note',
      category: 'jazz',
      dateTime: expectedUtcIso,
      ticketPrice: 65,
      seatsAvailable: 80,
    };

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ events: [SAMPLE_EVENT] }, 200))
      .mockResolvedValueOnce(jsonResponse({ event: createdEvent }, 201))
      .mockResolvedValueOnce(jsonResponse({ error: 'Event code already exists' }, 409));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<AdminSection token="admin-token" />);

    await waitFor(() => {
      expect(screen.getByText('Tech Conference')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Create Event' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Please complete all event fields with a valid date/time, non-negative price, and whole-number seats.'
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await user.type(screen.getByLabelText('Event Code'), 'EVT-202');
    await user.type(screen.getByLabelText('Event Name'), 'Summer Jazz');
    await user.type(screen.getByLabelText('Venue'), 'Blue Note');
    await user.type(screen.getByLabelText('Category'), 'jazz');
    await user.type(screen.getByLabelText('Date & Time'), '2027-07-20T19:15');
    await user.type(screen.getByLabelText('Ticket Price'), '65');
    await user.type(screen.getByLabelText('Seats Available'), '80');
    await user.click(screen.getByRole('button', { name: 'Create Event' }));

    await waitFor(() => {
      expect(screen.getByText('Summer Jazz')).toBeInTheDocument();
    });

    expect(screen.getByRole('status')).toHaveTextContent('Created event "Summer Jazz".');
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/events',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: 'Bearer admin-token',
          'Content-Type': 'application/json',
        }),
        body: JSON.stringify({
          eventCode: 'EVT-202',
          name: 'Summer Jazz',
          venue: 'Blue Note',
          category: 'jazz',
          dateTime: expectedUtcIso,
          ticketPrice: 65,
          seatsAvailable: 80,
        }),
      })
    );

    await user.type(screen.getByLabelText('Event Code'), 'EVT-202');
    await user.type(screen.getByLabelText('Event Name'), 'Duplicate Jazz');
    await user.type(screen.getByLabelText('Venue'), 'Club B');
    await user.type(screen.getByLabelText('Category'), 'jazz');
    await user.type(screen.getByLabelText('Date & Time'), '2027-07-21T19:15');
    await user.type(screen.getByLabelText('Ticket Price'), '50');
    await user.type(screen.getByLabelText('Seats Available'), '40');
    await user.click(screen.getByRole('button', { name: 'Create Event' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Event code already exists');
    });
  });

  it('edits an existing event, adds seats, and deletes an event with confirmation', async () => {
    const updatedEvent: EventItem = {
      ...SAMPLE_EVENT,
      name: 'Updated Tech Summit',
      venue: 'Grand Hall',
      ticketPrice: 75,
    };
    const moreSeatsEvent: EventItem = {
      ...updatedEvent,
      seatsAvailable: 150,
    };

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ events: [SAMPLE_EVENT] }, 200))
      .mockResolvedValueOnce(jsonResponse({ event: updatedEvent }, 200))
      .mockResolvedValueOnce(jsonResponse({ event: moreSeatsEvent }, 200))
      .mockResolvedValueOnce(jsonResponse({ message: 'Event deleted' }, 200));
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<AdminSection token="admin-token" />);

    await waitFor(() => {
      expect(screen.getByText('Tech Conference')).toBeInTheDocument();
    });

    // Edit flow
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    expect(screen.getByRole('heading', { name: 'Edit Event' })).toBeInTheDocument();
    expect(screen.getByLabelText('Date & Time')).toHaveValue(
      toDateTimeLocalValue(SAMPLE_EVENT.dateTime)
    );

    await user.clear(screen.getByLabelText('Event Name'));
    await user.type(screen.getByLabelText('Event Name'), 'Updated Tech Summit');
    await user.clear(screen.getByLabelText('Venue'));
    await user.type(screen.getByLabelText('Venue'), 'Grand Hall');
    await user.clear(screen.getByLabelText('Ticket Price'));
    await user.type(screen.getByLabelText('Ticket Price'), '75');
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));

    await waitFor(() => {
      expect(screen.getByText('Updated Tech Summit')).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/events/1',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({
          eventCode: 'EVT-101',
          name: 'Updated Tech Summit',
          venue: 'Grand Hall',
          category: 'conference',
          dateTime: fromDateTimeLocalValue(toDateTimeLocalValue(SAMPLE_EVENT.dateTime)),
          ticketPrice: 75,
          seatsAvailable: 100,
        }),
      })
    );

    // Add seats validation + success flow
    const addSeatsInput = screen.getByLabelText('Seats to add for Updated Tech Summit');
    await user.type(addSeatsInput, '0');
    await user.click(screen.getByRole('button', { name: 'Add Seats' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Seats must be a positive whole number'
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);

    await user.clear(addSeatsInput);
    await user.type(addSeatsInput, '50');
    await user.click(screen.getByRole('button', { name: 'Add Seats' }));

    await waitFor(() => {
      expect(screen.getByText('150 seats available')).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      '/api/events/1/add-seats',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ seats: 50 }),
      })
    );

    // Two-step delete confirmation flow
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(fetchMock).toHaveBeenCalledTimes(3);
    await user.click(screen.getByRole('button', { name: 'Confirm delete' }));

    await waitFor(() => {
      expect(screen.queryByText('Updated Tech Summit')).not.toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      4,
      '/api/events/1',
      expect.objectContaining({ method: 'DELETE' })
    );
    expect(screen.getByText('Event deleted.')).toBeInTheDocument();
  });

  it('scrolls the Edit Event heading into view below the sticky header and respects prefers-reduced-motion', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ events: [SAMPLE_EVENT] }, 200))
      .mockResolvedValueOnce(jsonResponse({ events: [SAMPLE_EVENT] }, 200));
    vi.stubGlobal('fetch', fetchMock);

    const scrollIntoViewMock = vi.fn();
    const originalScrollIntoView = HTMLElement.prototype.scrollIntoView;
    const originalMatchMedia = window.matchMedia;
    HTMLElement.prototype.scrollIntoView = scrollIntoViewMock;

    try {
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

      const user = userEvent.setup();
      const firstView = render(<AdminSection token="admin-token" />);

      await waitFor(() => {
        expect(screen.getByText('Tech Conference')).toBeInTheDocument();
      });

      const heading = screen.getByRole('heading', { name: 'Create Event' });
      expect(heading).toHaveClass('scroll-mt-24');

      await user.click(screen.getByRole('button', { name: 'Edit' }));

      expect(screen.getByRole('heading', { name: 'Edit Event' })).toBeInTheDocument();
      expect(scrollIntoViewMock).toHaveBeenCalledWith({
        behavior: 'smooth',
        block: 'start',
      });

      firstView.unmount();
      scrollIntoViewMock.mockClear();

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

      render(<AdminSection token="admin-token" />);

      await waitFor(() => {
        expect(screen.getByText('Tech Conference')).toBeInTheDocument();
      });

      await user.click(screen.getByRole('button', { name: 'Edit' }));

      expect(scrollIntoViewMock).toHaveBeenCalledWith({
        behavior: 'auto',
        block: 'start',
      });
    } finally {
      HTMLElement.prototype.scrollIntoView = originalScrollIntoView;
      window.matchMedia = originalMatchMedia;
    }
  });
});
