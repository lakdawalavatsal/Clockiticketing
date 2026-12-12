import bcrypt from 'bcryptjs';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import jwt from 'jsonwebtoken';
import type Database from 'better-sqlite3';
import { requireAdmin, requireAuth } from './middleware/auth';

export interface AppOptions {
  jwtSecret?: string;
  corsOrigins?: string[];
}

interface UserRow {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  role: string;
}

interface EventRow {
  id: number;
  event_code: string;
  name: string;
  venue: string;
  category: string;
  date_time: string;
  ticket_price: number;
  seats_available: number;
}

function toEventResponse(row: EventRow) {
  return {
    id: row.id,
    eventCode: row.event_code,
    name: row.name,
    venue: row.venue,
    category: row.category,
    dateTime: row.date_time,
    ticketPrice: row.ticket_price,
    seatsAvailable: row.seats_available,
  };
}

interface BookingRow {
  id: number;
  user_id: number;
  event_id: number;
  tickets: number;
  unit_price: number;
  total_price: number;
  status: string;
  booked_at: string;
}

function toBookingResponse(row: BookingRow) {
  return {
    id: row.id,
    userId: row.user_id,
    eventId: row.event_id,
    tickets: row.tickets,
    unitPrice: row.unit_price,
    totalPrice: row.total_price,
    status: row.status,
    bookedAt: row.booked_at,
  };
}

interface BookingWithEventRow extends BookingRow {
  event_code: string;
  event_name: string;
  event_venue: string;
  event_category: string;
  event_date_time: string;
  event_ticket_price: number;
  event_seats_available: number;
}

function toBookingWithEventResponse(row: BookingWithEventRow) {
  return {
    ...toBookingResponse(row),
    event: toEventResponse({
      id: row.event_id,
      event_code: row.event_code,
      name: row.event_name,
      venue: row.event_venue,
      category: row.event_category,
      date_time: row.event_date_time,
      ticket_price: row.event_ticket_price,
      seats_available: row.event_seats_available,
    }),
  };
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function addPartialTextFilter(
  conditions: string[],
  params: unknown[],
  column: 'name' | 'venue',
  rawValue: unknown
): void {
  if (!isNonEmptyString(rawValue)) {
    return;
  }

  const escaped = rawValue.trim().replace(/[\\%_]/g, '\\$&');
  conditions.push(`LOWER(${column}) LIKE LOWER(?) ESCAPE '\\'`);
  params.push(`%${escaped}%`);
}

function normalizeDateBound(rawValue: unknown, bound: 'start' | 'end'): string | undefined {
  if (!isNonEmptyString(rawValue)) {
    return undefined;
  }

  const trimmed = rawValue.trim();
  const candidate = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? `${trimmed}${bound === 'start' ? 'T00:00:00.000Z' : 'T23:59:59.999Z'}`
    : trimmed;

  const parsed = new Date(candidate);
  if (Number.isNaN(parsed.getTime())) {
    return undefined;
  }

  return parsed.toISOString();
}

function addDateBoundFilter(
  conditions: string[],
  params: unknown[],
  rawValue: unknown,
  bound: 'start' | 'end'
): void {
  const isoBound = normalizeDateBound(rawValue, bound);
  if (isoBound === undefined) {
    return;
  }

  const operator = bound === 'start' ? '>=' : '<=';
  conditions.push(`date_time ${operator} ?`);
  params.push(isoBound);
}

function isNonNegativeFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function parsePriceBound(
  rawValue: unknown
): { ok: true; value?: number } | { ok: false } {
  if (rawValue === undefined) {
    return { ok: true };
  }

  if (typeof rawValue !== 'string') {
    return { ok: false };
  }

  const trimmed = rawValue.trim();
  if (trimmed.length === 0) {
    return { ok: false };
  }

  const parsed = Number(trimmed);
  if (!isNonNegativeFiniteNumber(parsed)) {
    return { ok: false };
  }

  return { ok: true, value: parsed };
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1;
}

interface ValidEventInput {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: string;
  ticketPrice: number;
  seatsAvailable: number;
}

function parseEventInput(rawBody: unknown): ValidEventInput | null {
  const body = (rawBody ?? {}) as Record<string, unknown>;
  const {
    eventCode,
    name,
    venue,
    category,
    dateTime,
    ticketPrice,
    seatsAvailable,
  } = body;

  if (
    !isNonEmptyString(eventCode) ||
    !isNonEmptyString(name) ||
    !isNonEmptyString(venue) ||
    !isNonEmptyString(category) ||
    !isNonEmptyString(dateTime) ||
    !isNonNegativeFiniteNumber(ticketPrice) ||
    !isNonNegativeInteger(seatsAvailable)
  ) {
    return null;
  }

  return {
    eventCode,
    name,
    venue,
    category,
    dateTime,
    ticketPrice,
    seatsAvailable,
  };
}

function parsePositiveIntegerId(rawId: unknown): number | null {
  if (typeof rawId !== 'string' || !/^[1-9]\d*$/.test(rawId)) {
    return null;
  }

  const parsed = Number(rawId);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 'SQLITE_CONSTRAINT_UNIQUE'
  );
}

/**
 * Creates the Express application without starting a listening socket,
 * allowing tests to invoke routes directly via Supertest.
 */
export function createApp(db: Database.Database, options: AppOptions = {}): Express {
  const app = express();

  const allowedOrigins = new Set(
    (options.corsOrigins ?? [])
      .map((origin) => origin.trim().replace(/\/+$/, ''))
      .filter((origin) => origin.length > 0)
  );

  app.use((req, res, next) => {
    const rawOrigin = req.headers.origin;
    if (typeof rawOrigin !== 'string' || rawOrigin.trim().length === 0) {
      next();
      return;
    }

    const requestOrigin = rawOrigin.trim().replace(/\/+$/, '');
    res.setHeader('Vary', 'Origin');

    if (!allowedOrigins.has(requestOrigin)) {
      res.status(403).json({ error: 'Origin not allowed' });
      return;
    }

    res.setHeader('Access-Control-Allow-Origin', requestOrigin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }

    next();
  });

  app.use(express.json());

  const authenticate = options.jwtSecret
    ? requireAuth(options.jwtSecret)
    : (_req: Request, _res: Response, next: NextFunction) => {
        next(new Error('JWT secret is required'));
      };

  app.get('/api/health', (_req, res) => {
    db.prepare('SELECT 1').get();
    res.status(200).json({ status: 'ok' });
  });

  app.post('/api/auth/register', async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const { name, email, password } = body;

    if (!isNonEmptyString(name) || !isNonEmptyString(email) || !isNonEmptyString(password)) {
      res.status(400).json({ error: 'Name, email, and password are required' });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const role = 'user';

    try {
      const result = db
        .prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)')
        .run(name, email, passwordHash, role);

      res.status(201).json({
        user: {
          id: Number(result.lastInsertRowid),
          name,
          email,
          role,
        },
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        res.status(409).json({ error: 'Email is already registered' });
        return;
      }
      throw error;
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    if (!options.jwtSecret) {
      throw new Error('JWT secret is required');
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const { email, password } = body;

    if (!isNonEmptyString(email) || !isNonEmptyString(password)) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    const user = db
      .prepare('SELECT id, name, email, password_hash, role FROM users WHERE email = ?')
      .get(email) as UserRow | undefined;

    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    const token = jwt.sign({ userId: user.id, role: user.role }, options.jwtSecret, {
      expiresIn: '24h',
    });

    res.status(200).json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  });

  app.post('/api/events', authenticate, requireAdmin, (req, res) => {
    const input = parseEventInput(req.body);
    if (input === null) {
      res.status(400).json({ error: 'Invalid or missing event fields' });
      return;
    }

    try {
      const result = db
        .prepare(
          `INSERT INTO events (
            event_code, name, venue, category, date_time, ticket_price, seats_available
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          input.eventCode,
          input.name,
          input.venue,
          input.category,
          input.dateTime,
          input.ticketPrice,
          input.seatsAvailable
        );

      res.status(201).json({
        event: {
          id: Number(result.lastInsertRowid),
          ...input,
        },
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        res.status(409).json({ error: 'Event code already exists' });
        return;
      }
      throw error;
    }
  });

  app.put('/api/events/:id', authenticate, requireAdmin, (req, res) => {
    const eventId = parsePositiveIntegerId(req.params.id);
    if (eventId === null) {
      res.status(400).json({ error: 'Invalid event ID' });
      return;
    }

    const input = parseEventInput(req.body);
    if (input === null) {
      res.status(400).json({ error: 'Invalid or missing event fields' });
      return;
    }

    try {
      const result = db
        .prepare(
          `UPDATE events
           SET event_code = ?, name = ?, venue = ?, category = ?, date_time = ?, ticket_price = ?, seats_available = ?
           WHERE id = ?`
        )
        .run(
          input.eventCode,
          input.name,
          input.venue,
          input.category,
          input.dateTime,
          input.ticketPrice,
          input.seatsAvailable,
          eventId
        );

      if (result.changes === 0) {
        res.status(404).json({ error: 'Event not found' });
        return;
      }

      res.status(200).json({
        event: {
          id: eventId,
          ...input,
        },
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        res.status(409).json({ error: 'Event code already exists' });
        return;
      }
      throw error;
    }
  });

  app.delete('/api/events/:id', authenticate, requireAdmin, (req, res) => {
    const eventId = parsePositiveIntegerId(req.params.id);
    if (eventId === null) {
      res.status(400).json({ error: 'Invalid event ID' });
      return;
    }

    const result = db.prepare('DELETE FROM events WHERE id = ?').run(eventId);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Event not found' });
      return;
    }

    res.status(200).json({ message: 'Event deleted' });
  });

  app.post('/api/events/:id/add-seats', authenticate, requireAdmin, (req, res) => {
    const eventId = parsePositiveIntegerId(req.params.id);
    if (eventId === null) {
      res.status(400).json({ error: 'Invalid event ID' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const { seats } = body;
    if (!isPositiveInteger(seats)) {
      res.status(400).json({ error: 'Seats must be a positive whole number' });
      return;
    }

    const updated = db
      .prepare(
        `UPDATE events
         SET seats_available = seats_available + ?
         WHERE id = ?
         RETURNING id, event_code, name, venue, category, date_time, ticket_price, seats_available`
      )
      .get(seats, eventId) as EventRow | undefined;

    if (!updated) {
      res.status(404).json({ error: 'Event not found' });
      return;
    }

    res.status(200).json({
      event: toEventResponse(updated),
    });
  });

  app.post('/api/events/:id/book', authenticate, (req, res) => {
    const eventId = parsePositiveIntegerId(req.params.id);
    if (eventId === null) {
      res.status(400).json({ error: 'Invalid event ID' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const { tickets } = body;
    if (!isPositiveInteger(tickets)) {
      res.status(400).json({ error: 'Tickets must be a positive whole number' });
      return;
    }

    const userId = req.user!.userId;

    type BookingOutcome =
      | { status: 201; booking: BookingRow; event: EventRow }
      | { status: 400 | 401 | 404; error: string };

    const executeBooking = db.transaction((): BookingOutcome => {
      const userExists = db.prepare('SELECT id FROM users WHERE id = ?').get(userId);
      if (!userExists) {
        return { status: 401, error: 'Authentication required' };
      }

      const event = db
        .prepare(
          `SELECT id, event_code, name, venue, category, date_time, ticket_price, seats_available
           FROM events
           WHERE id = ?`
        )
        .get(eventId) as EventRow | undefined;

      if (!event) {
        return { status: 404, error: 'Event not found' };
      }

      const nowIso = new Date().toISOString();
      if (event.date_time <= nowIso) {
        return { status: 400, error: 'Past events cannot be booked' };
      }

      if (event.seats_available < tickets) {
        return { status: 400, error: 'Not enough seats available' };
      }

      const updatedEvent = db
        .prepare(
          `UPDATE events
           SET seats_available = seats_available - ?
           WHERE id = ? AND date_time > ? AND seats_available >= ?
           RETURNING id, event_code, name, venue, category, date_time, ticket_price, seats_available`
        )
        .get(tickets, eventId, nowIso, tickets) as EventRow | undefined;

      if (!updatedEvent) {
        return { status: 400, error: 'Not enough seats available' };
      }

      const unitPrice = updatedEvent.ticket_price;
      const totalPrice = Number((unitPrice * tickets).toFixed(6));
      const bookedAt = nowIso;
      const booking = db
        .prepare(
          `INSERT INTO bookings (
            user_id, event_id, tickets, unit_price, total_price, status, booked_at
          ) VALUES (?, ?, ?, ?, ?, 'confirmed', ?)
          RETURNING id, user_id, event_id, tickets, unit_price, total_price, status, booked_at`
        )
        .get(userId, eventId, tickets, unitPrice, totalPrice, bookedAt) as BookingRow;

      return { status: 201, booking, event: updatedEvent };
    });

    const outcome = executeBooking.immediate();
    if (outcome.status !== 201) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }

    res.status(201).json({
      booking: toBookingResponse(outcome.booking),
      event: toEventResponse(outcome.event),
    });
  });

  app.get('/api/bookings/me', authenticate, (req, res) => {
    const userId = req.user!.userId;
    const rows = db
      .prepare(
        `SELECT
           b.id,
           b.user_id,
           b.event_id,
           b.tickets,
           b.unit_price,
           b.total_price,
           b.status,
           b.booked_at,
           e.event_code AS event_code,
           e.name AS event_name,
           e.venue AS event_venue,
           e.category AS event_category,
           e.date_time AS event_date_time,
           e.ticket_price AS event_ticket_price,
           e.seats_available AS event_seats_available
         FROM bookings b
         INNER JOIN events e ON e.id = b.event_id
         WHERE b.user_id = ?
         ORDER BY b.booked_at DESC, b.id DESC`
      )
      .all(userId) as BookingWithEventRow[];

    res.status(200).json({
      bookings: rows.map(toBookingWithEventResponse),
    });
  });

  app.post('/api/bookings/:id/cancel', authenticate, (req, res) => {
    const bookingId = parsePositiveIntegerId(req.params.id);
    if (bookingId === null) {
      res.status(400).json({ error: 'Invalid booking ID' });
      return;
    }

    const userId = req.user!.userId;

    type CancelOutcome =
      | { status: 200; booking: BookingRow; event: EventRow }
      | { status: 400 | 403 | 404; error: string };

    const executeCancel = db.transaction((): CancelOutcome => {
      const booking = db
        .prepare(
          `SELECT
             b.id,
             b.user_id,
             b.event_id,
             b.tickets,
             b.unit_price,
             b.total_price,
             b.status,
             b.booked_at,
             e.date_time AS event_date_time
           FROM bookings b
           INNER JOIN events e ON e.id = b.event_id
           WHERE b.id = ?`
        )
        .get(bookingId) as (BookingRow & { event_date_time: string }) | undefined;

      if (!booking) {
        return { status: 404, error: 'Booking not found' };
      }

      if (booking.user_id !== userId) {
        return { status: 403, error: 'You can only cancel your own bookings' };
      }

      if (booking.status !== 'confirmed') {
        return { status: 400, error: 'Booking is already cancelled' };
      }

      const nowIso = new Date().toISOString();
      if (booking.event_date_time <= nowIso) {
        return { status: 400, error: 'Cannot cancel a booking after the event has started' };
      }

      const cancelledBooking = db
        .prepare(
          `UPDATE bookings
           SET status = 'cancelled'
           WHERE id = ? AND user_id = ? AND status = 'confirmed'
           RETURNING id, user_id, event_id, tickets, unit_price, total_price, status, booked_at`
        )
        .get(bookingId, userId) as BookingRow | undefined;

      if (!cancelledBooking) {
        return { status: 400, error: 'Booking is already cancelled' };
      }

      const updatedEvent = db
        .prepare(
          `UPDATE events
           SET seats_available = seats_available + ?
           WHERE id = ?
           RETURNING id, event_code, name, venue, category, date_time, ticket_price, seats_available`
        )
        .get(cancelledBooking.tickets, cancelledBooking.event_id) as EventRow;

      return { status: 200, booking: cancelledBooking, event: updatedEvent };
    });

    const outcome = executeCancel.immediate();
    if (outcome.status !== 200) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }

    res.status(200).json({
      booking: toBookingResponse(outcome.booking),
      event: toEventResponse(outcome.event),
    });
  });

  app.get('/api/events', authenticate, (_req, res) => {
    const nowIso = new Date().toISOString();
    const rows = db
      .prepare(
        `SELECT id, event_code, name, venue, category, date_time, ticket_price, seats_available
         FROM events
         WHERE date_time > ?
         ORDER BY date_time ASC`
      )
      .all(nowIso) as EventRow[];

    res.status(200).json({
      events: rows.map(toEventResponse),
    });
  });

  app.get('/api/events/search', authenticate, (req, res) => {
    const minPrice = parsePriceBound(req.query.minPrice);
    const maxPrice = parsePriceBound(req.query.maxPrice);
    if (!minPrice.ok || !maxPrice.ok) {
      res.status(400).json({ error: 'minPrice and maxPrice must be non-negative numbers' });
      return;
    }

    const nowIso = new Date().toISOString();
    const rawCategory = req.query.category;
    const category = isNonEmptyString(rawCategory) ? rawCategory.trim() : undefined;

    const conditions = ['date_time > ?'];
    const params: unknown[] = [nowIso];

    if (category !== undefined) {
      conditions.push('LOWER(category) = LOWER(?)');
      params.push(category);
    }

    addPartialTextFilter(conditions, params, 'name', req.query.name);
    addPartialTextFilter(conditions, params, 'venue', req.query.venue);
    addDateBoundFilter(conditions, params, req.query.startDate, 'start');
    addDateBoundFilter(conditions, params, req.query.endDate, 'end');

    const priceBounds: Array<[string, number | undefined]> = [
      ['>=', minPrice.value],
      ['<=', maxPrice.value],
    ];
    for (const [operator, value] of priceBounds) {
      if (value !== undefined) {
        conditions.push(`ticket_price ${operator} ?`);
        params.push(value);
      }
    }

    const rows = db
      .prepare(
        `SELECT id, event_code, name, venue, category, date_time, ticket_price, seats_available
         FROM events
         WHERE ${conditions.join(' AND ')}
         ORDER BY date_time ASC`
      )
      .all(...params) as EventRow[];

    res.status(200).json({
      events: rows.map(toEventResponse),
    });
  });

  return app;
}
