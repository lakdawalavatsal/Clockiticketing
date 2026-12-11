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
});
