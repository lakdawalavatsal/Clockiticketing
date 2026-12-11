import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type Database from 'better-sqlite3';
import { createApp } from '../src/app';
import { createDatabase } from '../src/db';

const TEST_JWT_SECRET = 'test-only-jwt-secret';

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

describe('Bookings API', () => {
  let tempDir: string;
  let db: Database.Database;

  beforeAll(() => {
    // Use an isolated temporary SQLite file on disk so tests never touch dev data.
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-booking-bookings-test-'));
    const testDbPath = path.join(tempDir, 'test.sqlite');
    db = createDatabase(testDbPath);
  });

  beforeEach(() => {
    const hasBookings = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'bookings'")
      .get();
    if (hasBookings) {
      db.exec('DELETE FROM bookings');
    }
    db.exec('DELETE FROM events');
    db.exec('DELETE FROM users');
  });

  afterAll(() => {
    db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  describe('POST /api/events/:id/book', () => {
    it('creates a confirmed booking with price snapshots, decrements seats, and returns 201', async () => {
      const app = createApp(db, { jwtSecret: TEST_JWT_SECRET });

      const userInsert = db
        .prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)')
        .run('Alice User', 'alice@example.com', 'hashed-password', 'user');
      const userId = Number(userInsert.lastInsertRowid);
      const userToken = jwt.sign({ userId, role: 'user' }, TEST_JWT_SECRET, {
        expiresIn: '1h',
      });

      const futureDateTime = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      const eventInsert = db
        .prepare(
          `INSERT INTO events (
            event_code, name, venue, category, date_time, ticket_price, seats_available
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          'EVT-BOOK-1',
          'Upcoming Concert',
          'Main Arena',
          'concert',
          futureDateTime,
          75,
          10
        );
      const eventId = Number(eventInsert.lastInsertRowid);

      const response = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 2 });

      expect(response.status).toBe(201);
      expect(typeof response.body.booking?.id).toBe('number');
      expect(typeof response.body.booking?.bookedAt).toBe('string');
      expect(Number.isNaN(Date.parse(response.body.booking.bookedAt))).toBe(false);

      expect(response.body).toEqual({
        booking: {
          id: response.body.booking.id,
          userId,
          eventId,
          tickets: 2,
          unitPrice: 75,
          totalPrice: 150,
          status: 'confirmed',
          bookedAt: response.body.booking.bookedAt,
        },
        event: {
          id: eventId,
          eventCode: 'EVT-BOOK-1',
          name: 'Upcoming Concert',
          venue: 'Main Arena',
          category: 'concert',
          dateTime: futureDateTime,
          ticketPrice: 75,
          seatsAvailable: 8,
        },
      });

      const eventRow = db
        .prepare('SELECT seats_available FROM events WHERE id = ?')
        .get(eventId) as { seats_available: number } | undefined;
      expect(eventRow).toEqual({ seats_available: 8 });

      const bookingRow = db
        .prepare(
          `SELECT id, user_id, event_id, tickets, unit_price, total_price, status, booked_at
           FROM bookings
           WHERE id = ?`
        )
        .get(response.body.booking.id) as BookingRow | undefined;

      expect(bookingRow).toEqual({
        id: response.body.booking.id,
        user_id: userId,
        event_id: eventId,
        tickets: 2,
        unit_price: 75,
        total_price: 150,
        status: 'confirmed',
        booked_at: response.body.booking.bookedAt,
      });
    });

    function seedUserAndEvent(options?: {
      eventCode?: string;
      dateTime?: string;
      ticketPrice?: number;
      seatsAvailable?: number;
    }) {
      const userInsert = db
        .prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)')
        .run('Bob User', 'bob@example.com', 'hashed-password', 'user');
      const userId = Number(userInsert.lastInsertRowid);
      const userToken = jwt.sign({ userId, role: 'user' }, TEST_JWT_SECRET, {
        expiresIn: '1h',
      });

      const dateTime =
        options?.dateTime ?? new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      const ticketPrice = options?.ticketPrice ?? 75;
      const seatsAvailable = options?.seatsAvailable ?? 10;
      const eventInsert = db
        .prepare(
          `INSERT INTO events (
            event_code, name, venue, category, date_time, ticket_price, seats_available
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          options?.eventCode ?? 'EVT-BOOK-TEST',
          'Sample Show',
          'Main Hall',
          'concert',
          dateTime,
          ticketPrice,
          seatsAvailable
        );
      const eventId = Number(eventInsert.lastInsertRowid);

      return { userId, userToken, eventId };
    }

    it('returns 401 and leaves seats and bookings unchanged when requesting without a token', async () => {
      const app = createApp(db, { jwtSecret: TEST_JWT_SECRET });
      const { eventId } = seedUserAndEvent();

      const response = await request(app)
        .post(`/api/events/${eventId}/book`)
        .send({ tickets: 2 });

      expect(response.status).toBe(401);
      expect(response.body).toEqual({ error: 'Authentication required' });

      const eventRow = db
        .prepare('SELECT seats_available FROM events WHERE id = ?')
        .get(eventId) as { seats_available: number };
      expect(eventRow.seats_available).toBe(10);

      const bookingCount = db
        .prepare('SELECT COUNT(*) AS count FROM bookings')
        .get() as { count: number };
      expect(bookingCount.count).toBe(0);
    });

    it('returns 400 and leaves seats and bookings unchanged when tickets is invalid', async () => {
      const app = createApp(db, { jwtSecret: TEST_JWT_SECRET });
      const { userToken, eventId } = seedUserAndEvent();

      const invalidPayloads: unknown[] = [
        {},
        { tickets: 0 },
        { tickets: -2 },
        { tickets: 1.5 },
        { tickets: '2' },
      ];

      for (const payload of invalidPayloads) {
        const response = await request(app)
          .post(`/api/events/${eventId}/book`)
          .set('Authorization', `Bearer ${userToken}`)
          .send(payload as Record<string, unknown>);

        expect(response.status).toBe(400);
        expect(response.body).toEqual({ error: 'Tickets must be a positive whole number' });
      }

      const eventRow = db
        .prepare('SELECT seats_available FROM events WHERE id = ?')
        .get(eventId) as { seats_available: number };
      expect(eventRow.seats_available).toBe(10);

      const bookingCount = db
        .prepare('SELECT COUNT(*) AS count FROM bookings')
        .get() as { count: number };
      expect(bookingCount.count).toBe(0);
    });

    it('returns 400 and leaves seats and bookings unchanged when booking a past event', async () => {
      const app = createApp(db, { jwtSecret: TEST_JWT_SECRET });
      const pastDateTime = new Date(Date.now() - 60 * 60 * 1000).toISOString();
      const { userToken, eventId } = seedUserAndEvent({
        eventCode: 'EVT-PAST',
        dateTime: pastDateTime,
      });

      const response = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 2 });

      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: 'Past events cannot be booked' });

      const eventRow = db
        .prepare('SELECT seats_available FROM events WHERE id = ?')
        .get(eventId) as { seats_available: number };
      expect(eventRow.seats_available).toBe(10);

      const bookingCount = db
        .prepare('SELECT COUNT(*) AS count FROM bookings')
        .get() as { count: number };
      expect(bookingCount.count).toBe(0);
    });

    it('returns 400 and leaves seats and bookings unchanged when requesting more tickets than available', async () => {
      const app = createApp(db, { jwtSecret: TEST_JWT_SECRET });
      const { userToken, eventId } = seedUserAndEvent({
        eventCode: 'EVT-LIMITED',
        seatsAvailable: 3,
      });

      const response = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 4 });

      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: 'Not enough seats available' });

      const eventRow = db
        .prepare('SELECT seats_available FROM events WHERE id = ?')
        .get(eventId) as { seats_available: number };
      expect(eventRow.seats_available).toBe(3);

      const bookingCount = db
        .prepare('SELECT COUNT(*) AS count FROM bookings')
        .get() as { count: number };
      expect(bookingCount.count).toBe(0);
    });

    it('returns 400 for an invalid event ID and 404 for an unknown event ID without creating bookings', async () => {
      const app = createApp(db, { jwtSecret: TEST_JWT_SECRET });
      const { userToken } = seedUserAndEvent();

      const invalidIdResponse = await request(app)
        .post('/api/events/abc/book')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 1 });

      expect(invalidIdResponse.status).toBe(400);
      expect(invalidIdResponse.body).toEqual({ error: 'Invalid event ID' });

      const missingEventResponse = await request(app)
        .post('/api/events/99999/book')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 1 });

      expect(missingEventResponse.status).toBe(404);
      expect(missingEventResponse.body).toEqual({ error: 'Event not found' });

      const bookingCount = db
        .prepare('SELECT COUNT(*) AS count FROM bookings')
        .get() as { count: number };
      expect(bookingCount.count).toBe(0);
    });

    it('preserves the booking price snapshot even if the event ticket price changes later', async () => {
      const app = createApp(db, { jwtSecret: TEST_JWT_SECRET });
      const { userToken, eventId } = seedUserAndEvent({
        eventCode: 'EVT-PRICE-LOCK',
        ticketPrice: 75,
        seatsAvailable: 10,
      });

      const response = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 2 });

      expect(response.status).toBe(201);
      const bookingId = response.body.booking.id as number;

      db.prepare('UPDATE events SET ticket_price = ? WHERE id = ?').run(120, eventId);

      const bookingRow = db
        .prepare('SELECT unit_price, total_price FROM bookings WHERE id = ?')
        .get(bookingId) as { unit_price: number; total_price: number } | undefined;

      expect(bookingRow).toEqual({
        unit_price: 75,
        total_price: 150,
      });
    });
  });

  describe('GET /api/bookings/me', () => {
    it('returns only the authenticated user bookings, newest first, with nested event details', async () => {
      const app = createApp(db, { jwtSecret: TEST_JWT_SECRET });

      const insertUser = db.prepare(
        'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)'
      );
      const aliceInsert = insertUser.run('Alice', 'alice@example.com', 'hash-a', 'user');
      const bobInsert = insertUser.run('Bob', 'bob@example.com', 'hash-b', 'user');
      const aliceId = Number(aliceInsert.lastInsertRowid);
      const bobId = Number(bobInsert.lastInsertRowid);

      const aliceToken = jwt.sign({ userId: aliceId, role: 'user' }, TEST_JWT_SECRET, {
        expiresIn: '1h',
      });

      const event1DateTime = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      const event2DateTime = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();

      const insertEvent = db.prepare(
        `INSERT INTO events (
          event_code, name, venue, category, date_time, ticket_price, seats_available
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      );
      const event1Insert = insertEvent.run(
        'EVT-1',
        'Rock Concert',
        'Main Arena',
        'concert',
        event1DateTime,
        60,
        90
      );
      const event2Insert = insertEvent.run(
        'EVT-2',
        'Tech Summit',
        'City Hall',
        'conference',
        event2DateTime,
        120,
        40
      );
      const event1Id = Number(event1Insert.lastInsertRowid);
      const event2Id = Number(event2Insert.lastInsertRowid);

      const insertBooking = db.prepare(
        `INSERT INTO bookings (
          user_id, event_id, tickets, unit_price, total_price, status, booked_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      );
      const aliceOlderBooking = insertBooking.run(
        aliceId,
        event1Id,
        2,
        60,
        120,
        'confirmed',
        '2026-12-10T10:00:00.000Z'
      );
      const aliceNewerBooking = insertBooking.run(
        aliceId,
        event2Id,
        1,
        120,
        120,
        'confirmed',
        '2026-12-11T10:00:00.000Z'
      );
      insertBooking.run(
        bobId,
        event1Id,
        3,
        60,
        180,
        'confirmed',
        '2026-12-11T12:00:00.000Z'
      );

      const response = await request(app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${aliceToken}`);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        bookings: [
          {
            id: Number(aliceNewerBooking.lastInsertRowid),
            userId: aliceId,
            eventId: event2Id,
            tickets: 1,
            unitPrice: 120,
            totalPrice: 120,
            status: 'confirmed',
            bookedAt: '2026-12-11T10:00:00.000Z',
            event: {
              id: event2Id,
              eventCode: 'EVT-2',
              name: 'Tech Summit',
              venue: 'City Hall',
              category: 'conference',
              dateTime: event2DateTime,
              ticketPrice: 120,
              seatsAvailable: 40,
            },
          },
          {
            id: Number(aliceOlderBooking.lastInsertRowid),
            userId: aliceId,
            eventId: event1Id,
            tickets: 2,
            unitPrice: 60,
            totalPrice: 120,
            status: 'confirmed',
            bookedAt: '2026-12-10T10:00:00.000Z',
            event: {
              id: event1Id,
              eventCode: 'EVT-1',
              name: 'Rock Concert',
              venue: 'Main Arena',
              category: 'concert',
              dateTime: event1DateTime,
              ticketPrice: 60,
              seatsAvailable: 90,
            },
          },
        ],
      });

      const totalBookings = db
        .prepare('SELECT COUNT(*) AS count FROM bookings')
        .get() as { count: number };
      expect(totalBookings.count).toBe(3);
    });

    it('returns 401 with { error: "Authentication required" } when requesting without a token', async () => {
      const app = createApp(db, { jwtSecret: TEST_JWT_SECRET });

      const response = await request(app).get('/api/bookings/me');

      expect(response.status).toBe(401);
      expect(response.body).toEqual({ error: 'Authentication required' });
    });
  });

  describe('POST /api/bookings/:id/cancel', () => {
    it('cancels the owner confirmed booking before the event starts, restores seats, and returns 200', async () => {
      const app = createApp(db, { jwtSecret: TEST_JWT_SECRET });

      const userInsert = db
        .prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)')
        .run('Alice', 'alice@example.com', 'hash-a', 'user');
      const userId = Number(userInsert.lastInsertRowid);
      const aliceToken = jwt.sign({ userId, role: 'user' }, TEST_JWT_SECRET, {
        expiresIn: '1h',
      });

      const futureDateTime = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      const eventInsert = db
        .prepare(
          `INSERT INTO events (
            event_code, name, venue, category, date_time, ticket_price, seats_available
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          'EVT-CANCEL-1',
          'Upcoming Show',
          'Main Arena',
          'concert',
          futureDateTime,
          75,
          7
        );
      const eventId = Number(eventInsert.lastInsertRowid);

      const bookingInsert = db
        .prepare(
          `INSERT INTO bookings (
            user_id, event_id, tickets, unit_price, total_price, status, booked_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(userId, eventId, 3, 75, 225, 'confirmed', '2026-12-11T10:00:00.000Z');
      const bookingId = Number(bookingInsert.lastInsertRowid);

      const response = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${aliceToken}`);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        booking: {
          id: bookingId,
          userId,
          eventId,
          tickets: 3,
          unitPrice: 75,
          totalPrice: 225,
          status: 'cancelled',
          bookedAt: '2026-12-11T10:00:00.000Z',
        },
        event: {
          id: eventId,
          eventCode: 'EVT-CANCEL-1',
          name: 'Upcoming Show',
          venue: 'Main Arena',
          category: 'concert',
          dateTime: futureDateTime,
          ticketPrice: 75,
          seatsAvailable: 10,
        },
      });

      const bookingRow = db
        .prepare('SELECT status FROM bookings WHERE id = ?')
        .get(bookingId) as { status: string } | undefined;
      expect(bookingRow).toEqual({ status: 'cancelled' });

      const eventRow = db
        .prepare('SELECT seats_available FROM events WHERE id = ?')
        .get(eventId) as { seats_available: number } | undefined;
      expect(eventRow).toEqual({ seats_available: 10 });
    });

    function seedBooking(options?: {
      eventCode?: string;
      eventDateTime?: string;
      seatsAvailable?: number;
      tickets?: number;
      status?: 'confirmed' | 'cancelled';
    }) {
      const insertUser = db.prepare(
        'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)'
      );
      const ownerInsert = insertUser.run('Owner User', 'owner@example.com', 'hash-1', 'user');
      const otherInsert = insertUser.run('Other User', 'other@example.com', 'hash-2', 'user');
      const ownerId = Number(ownerInsert.lastInsertRowid);
      const otherId = Number(otherInsert.lastInsertRowid);

      const ownerToken = jwt.sign({ userId: ownerId, role: 'user' }, TEST_JWT_SECRET, {
        expiresIn: '1h',
      });
      const otherToken = jwt.sign({ userId: otherId, role: 'user' }, TEST_JWT_SECRET, {
        expiresIn: '1h',
      });

      const dateTime =
        options?.eventDateTime ?? new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      const seatsAvailable = options?.seatsAvailable ?? 7;
      const tickets = options?.tickets ?? 3;
      const eventInsert = db
        .prepare(
          `INSERT INTO events (
            event_code, name, venue, category, date_time, ticket_price, seats_available
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          options?.eventCode ?? 'EVT-CANCEL-TEST',
          'Sample Event',
          'Main Arena',
          'concert',
          dateTime,
          75,
          seatsAvailable
        );
      const eventId = Number(eventInsert.lastInsertRowid);

      const bookingInsert = db
        .prepare(
          `INSERT INTO bookings (
            user_id, event_id, tickets, unit_price, total_price, status, booked_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          ownerId,
          eventId,
          tickets,
          75,
          75 * tickets,
          options?.status ?? 'confirmed',
          '2026-12-11T10:00:00.000Z'
        );
      const bookingId = Number(bookingInsert.lastInsertRowid);

      return { ownerId, ownerToken, otherToken, eventId, bookingId };
    }

    it('returns 401 and leaves booking and seats unchanged when requesting without a token', async () => {
      const app = createApp(db, { jwtSecret: TEST_JWT_SECRET });
      const { bookingId, eventId } = seedBooking();

      const response = await request(app).post(`/api/bookings/${bookingId}/cancel`);

      expect(response.status).toBe(401);
      expect(response.body).toEqual({ error: 'Authentication required' });

      const bookingRow = db
        .prepare('SELECT status FROM bookings WHERE id = ?')
        .get(bookingId) as { status: string };
      expect(bookingRow.status).toBe('confirmed');

      const eventRow = db
        .prepare('SELECT seats_available FROM events WHERE id = ?')
        .get(eventId) as { seats_available: number };
      expect(eventRow.seats_available).toBe(7);
    });

    it('returns 403 and leaves booking and seats unchanged when a non-owner tries to cancel', async () => {
      const app = createApp(db, { jwtSecret: TEST_JWT_SECRET });
      const { otherToken, bookingId, eventId } = seedBooking();

      const response = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${otherToken}`);

      expect(response.status).toBe(403);
      expect(response.body).toEqual({ error: 'You can only cancel your own bookings' });

      const bookingRow = db
        .prepare('SELECT status FROM bookings WHERE id = ?')
        .get(bookingId) as { status: string };
      expect(bookingRow.status).toBe('confirmed');

      const eventRow = db
        .prepare('SELECT seats_available FROM events WHERE id = ?')
        .get(eventId) as { seats_available: number };
      expect(eventRow.seats_available).toBe(7);
    });

    it('returns 400 and leaves booking and seats unchanged when cancelling after the event starts', async () => {
      const app = createApp(db, { jwtSecret: TEST_JWT_SECRET });
      const pastDateTime = new Date(Date.now() - 60 * 60 * 1000).toISOString();
      const { ownerToken, bookingId, eventId } = seedBooking({
        eventCode: 'EVT-STARTED',
        eventDateTime: pastDateTime,
      });

      const response = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${ownerToken}`);

      expect(response.status).toBe(400);
      expect(response.body).toEqual({
        error: 'Cannot cancel a booking after the event has started',
      });

      const bookingRow = db
        .prepare('SELECT status FROM bookings WHERE id = ?')
        .get(bookingId) as { status: string };
      expect(bookingRow.status).toBe('confirmed');

      const eventRow = db
        .prepare('SELECT seats_available FROM events WHERE id = ?')
        .get(eventId) as { seats_available: number };
      expect(eventRow.seats_available).toBe(7);
    });

    it('returns 400 on repeated cancellation and restores seats only once while preserving booking details', async () => {
      const app = createApp(db, { jwtSecret: TEST_JWT_SECRET });
      const { ownerToken, bookingId, eventId } = seedBooking({
        seatsAvailable: 7,
        tickets: 3,
      });

      const firstResponse = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(firstResponse.status).toBe(200);

      const secondResponse = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(secondResponse.status).toBe(400);
      expect(secondResponse.body).toEqual({ error: 'Booking is already cancelled' });

      const eventRow = db
        .prepare('SELECT seats_available FROM events WHERE id = ?')
        .get(eventId) as { seats_available: number };
      expect(eventRow.seats_available).toBe(10);

      const bookingRow = db
        .prepare('SELECT tickets, unit_price, total_price, status FROM bookings WHERE id = ?')
        .get(bookingId) as {
          tickets: number;
          unit_price: number;
          total_price: number;
          status: string;
        };
      expect(bookingRow).toEqual({
        tickets: 3,
        unit_price: 75,
        total_price: 225,
        status: 'cancelled',
      });
    });

    it('returns 400 for an invalid booking ID and 404 for an unknown booking ID', async () => {
      const app = createApp(db, { jwtSecret: TEST_JWT_SECRET });
      const { ownerToken, bookingId, eventId } = seedBooking();

      const invalidIdResponse = await request(app)
        .post('/api/bookings/abc/cancel')
        .set('Authorization', `Bearer ${ownerToken}`);

      expect(invalidIdResponse.status).toBe(400);
      expect(invalidIdResponse.body).toEqual({ error: 'Invalid booking ID' });

      const missingBookingResponse = await request(app)
        .post('/api/bookings/99999/cancel')
        .set('Authorization', `Bearer ${ownerToken}`);

      expect(missingBookingResponse.status).toBe(404);
      expect(missingBookingResponse.body).toEqual({ error: 'Booking not found' });

      const bookingRow = db
        .prepare('SELECT status FROM bookings WHERE id = ?')
        .get(bookingId) as { status: string };
      expect(bookingRow.status).toBe('confirmed');

      const eventRow = db
        .prepare('SELECT seats_available FROM events WHERE id = ?')
        .get(eventId) as { seats_available: number };
      expect(eventRow.seats_available).toBe(7);
    });
  });
});
