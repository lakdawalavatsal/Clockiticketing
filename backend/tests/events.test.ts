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

describe('Events API', () => {
  let tempDir: string;
  let db: Database.Database;

  beforeAll(() => {
    // Use an isolated temporary SQLite file on disk so tests never touch dev data.
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-booking-events-test-'));
    const testDbPath = path.join(tempDir, 'test.sqlite');
    db = createDatabase(testDbPath);
  });

  beforeEach(() => {
    db.exec('DELETE FROM events');
  });

  afterAll(() => {
    db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  describe('POST /api/events', () => {

  it('returns 401 with { error: "Authentication required" } when posting without a token', async () => {
    const app = createApp(db, { jwtSecret: TEST_JWT_SECRET });

    const response = await request(app).post('/api/events').send({
      eventCode: 'EVT-101',
      name: 'Tech Conference',
      venue: 'City Hall',
      category: 'conference',
      dateTime: '2027-06-15T10:00:00.000Z',
      ticketPrice: 50,
      seatsAvailable: 100,
    });

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: 'Authentication required' });
  });

  it('returns 403 with { error: "Admin access required" } when a non-admin user posts an event', async () => {
    const app = createApp(db, { jwtSecret: TEST_JWT_SECRET });
    const userToken = jwt.sign({ userId: 1, role: 'user' }, TEST_JWT_SECRET, {
      expiresIn: '1h',
    });

    const response = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        eventCode: 'EVT-101',
        name: 'Tech Conference',
        venue: 'City Hall',
        category: 'conference',
        dateTime: '2027-06-15T10:00:00.000Z',
        ticketPrice: 50,
        seatsAvailable: 100,
      });

    expect(response.status).toBe(403);
    expect(response.body).toEqual({ error: 'Admin access required' });
  });

  it('creates an event and returns 201 when an admin posts valid event details', async () => {
    const app = createApp(db, { jwtSecret: TEST_JWT_SECRET });
    const adminToken = jwt.sign({ userId: 1, role: 'admin' }, TEST_JWT_SECRET, {
      expiresIn: '1h',
    });

    const payload = {
      eventCode: 'EVT-101',
      name: 'Tech Conference',
      venue: 'City Hall',
      category: 'conference',
      dateTime: '2027-06-15T10:00:00.000Z',
      ticketPrice: 50,
      seatsAvailable: 100,
    };

    const response = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(payload);

    expect(response.status).toBe(201);
    expect(response.body.event).toMatchObject(payload);
    expect(typeof response.body.event.id).toBe('number');

    const savedEvent = db
      .prepare(
        'SELECT id, event_code, name, venue, category, date_time, ticket_price, seats_available FROM events WHERE id = ?'
      )
      .get(response.body.event.id) as EventRow | undefined;

    expect(savedEvent).toEqual({
      id: response.body.event.id,
      event_code: 'EVT-101',
      name: 'Tech Conference',
      venue: 'City Hall',
      category: 'conference',
      date_time: '2027-06-15T10:00:00.000Z',
      ticket_price: 50,
      seats_available: 100,
    });
  });

  it('returns 409 and does not create a second event when an admin posts a duplicate eventCode', async () => {
    const app = createApp(db, { jwtSecret: TEST_JWT_SECRET });
    const adminToken = jwt.sign({ userId: 1, role: 'admin' }, TEST_JWT_SECRET, {
      expiresIn: '1h',
    });

    const firstResponse = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'EVT-101',
        name: 'Tech Conference',
        venue: 'City Hall',
        category: 'conference',
        dateTime: '2027-06-15T10:00:00.000Z',
        ticketPrice: 50,
        seatsAvailable: 100,
      });
    expect(firstResponse.status).toBe(201);

    const secondResponse = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'EVT-101',
        name: 'Music Festival',
        venue: 'Main Arena',
        category: 'concert',
        dateTime: '2027-07-20T18:00:00.000Z',
        ticketPrice: 75,
        seatsAvailable: 200,
      });

    expect(secondResponse.status).toBe(409);
    expect(secondResponse.body).toEqual({ error: 'Event code already exists' });

    const row = db
      .prepare('SELECT COUNT(*) AS count FROM events WHERE event_code = ?')
      .get('EVT-101') as { count: number };
    expect(row.count).toBe(1);
  });

  it('returns 400 and does not insert an event when required fields are missing or have the wrong type', async () => {
    const app = createApp(db, { jwtSecret: TEST_JWT_SECRET });
    const adminToken = jwt.sign({ userId: 1, role: 'admin' }, TEST_JWT_SECRET, {
      expiresIn: '1h',
    });

    const invalidPayloads: unknown[] = [
      {},
      {
        eventCode: 'EVT-101',
        venue: 'City Hall',
        category: 'conference',
        dateTime: '2027-06-15T10:00:00.000Z',
        ticketPrice: 50,
        seatsAvailable: 100,
      },
      {
        eventCode: '   ',
        name: 'Tech Conference',
        venue: 'City Hall',
        category: 'conference',
        dateTime: '2027-06-15T10:00:00.000Z',
        ticketPrice: 50,
        seatsAvailable: 100,
      },
      {
        eventCode: 'EVT-101',
        name: 'Tech Conference',
        venue: 'City Hall',
        category: 'conference',
        dateTime: '2027-06-15T10:00:00.000Z',
        ticketPrice: '50',
        seatsAvailable: 100,
      },
      {
        eventCode: 'EVT-101',
        name: 'Tech Conference',
        venue: 'City Hall',
        category: 'conference',
        dateTime: '2027-06-15T10:00:00.000Z',
        ticketPrice: 50,
        seatsAvailable: '100',
      },
      {
        eventCode: 'EVT-101',
        name: 'Tech Conference',
        venue: 'City Hall',
        category: 'conference',
        dateTime: '2027-06-15T10:00:00.000Z',
        ticketPrice: 50,
        seatsAvailable: 10.5,
      },
    ];

    for (const payload of invalidPayloads) {
      const response = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(payload as Record<string, unknown>);

      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: 'Invalid or missing event fields' });
    }

    const row = db.prepare('SELECT COUNT(*) AS count FROM events').get() as { count: number };
    expect(row.count).toBe(0);
  });
  });

  describe('GET /api/events', () => {
    it('returns 200 with only upcoming events when an authenticated user requests GET /api/events', async () => {
      const app = createApp(db, { jwtSecret: TEST_JWT_SECRET });
      const userToken = jwt.sign({ userId: 1, role: 'user' }, TEST_JWT_SECRET, {
        expiresIn: '1h',
      });

      const pastDateTime = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const futureDateTime = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

      const insertEvent = db.prepare(
        `INSERT INTO events (
          event_code, name, venue, category, date_time, ticket_price, seats_available
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      );

      insertEvent.run(
        'EVT-PAST',
        'Past Show',
        'Old Hall',
        'theatre',
        pastDateTime,
        40,
        50
      );

      const futureInsert = insertEvent.run(
        'EVT-FUTURE',
        'Upcoming Concert',
        'Main Arena',
        'concert',
        futureDateTime,
        75,
        150
      );

      const response = await request(app)
        .get('/api/events')
        .set('Authorization', `Bearer ${userToken}`);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        events: [
          {
            id: Number(futureInsert.lastInsertRowid),
            eventCode: 'EVT-FUTURE',
            name: 'Upcoming Concert',
            venue: 'Main Arena',
            category: 'concert',
            dateTime: futureDateTime,
            ticketPrice: 75,
            seatsAvailable: 150,
          },
        ],
      });
    });

    it('returns 401 with { error: "Authentication required" } when requesting GET /api/events without a token', async () => {
      const app = createApp(db, { jwtSecret: TEST_JWT_SECRET });
      const response = await request(app).get('/api/events');

      expect(response.status).toBe(401);
      expect(response.body).toEqual({ error: 'Authentication required' });
    });
  });

  describe('GET /api/events/search', () => {
    it('returns 200 with only matching upcoming events when filtering by category', async () => {
      const app = createApp(db, { jwtSecret: TEST_JWT_SECRET });
      const userToken = jwt.sign({ userId: 1, role: 'user' }, TEST_JWT_SECRET, {
        expiresIn: '1h',
      });

      const concertDateTime = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      const sportsDateTime = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();

      const insertEvent = db.prepare(
        `INSERT INTO events (
          event_code, name, venue, category, date_time, ticket_price, seats_available
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      );

      const concertInsert = insertEvent.run(
        'EVT-CONCERT',
        'Summer Rock Concert',
        'Main Arena',
        'concert',
        concertDateTime,
        75,
        150
      );

      insertEvent.run(
        'EVT-SPORTS',
        'City Derby',
        'National Stadium',
        'sports',
        sportsDateTime,
        60,
        300
      );

      const response = await request(app)
        .get('/api/events/search?category=concert')
        .set('Authorization', `Bearer ${userToken}`);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        events: [
          {
            id: Number(concertInsert.lastInsertRowid),
            eventCode: 'EVT-CONCERT',
            name: 'Summer Rock Concert',
            venue: 'Main Arena',
            category: 'concert',
            dateTime: concertDateTime,
            ticketPrice: 75,
            seatsAvailable: 150,
          },
        ],
      });
    });

    it('returns 200 with only upcoming events matching the name query (case-insensitive partial match)', async () => {
      const app = createApp(db, { jwtSecret: TEST_JWT_SECRET });
      const userToken = jwt.sign({ userId: 1, role: 'user' }, TEST_JWT_SECRET, {
        expiresIn: '1h',
      });

      const rockDateTime = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      const techDateTime = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();

      const insertEvent = db.prepare(
        `INSERT INTO events (
          event_code, name, venue, category, date_time, ticket_price, seats_available
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      );

      const rockInsert = insertEvent.run(
        'EVT-ROCK',
        'Summer Rock Concert',
        'Main Arena',
        'concert',
        rockDateTime,
        75,
        150
      );

      insertEvent.run(
        'EVT-TECH',
        'Annual Tech Summit',
        'Convention Center',
        'conference',
        techDateTime,
        120,
        200
      );

      const response = await request(app)
        .get('/api/events/search?name=rock')
        .set('Authorization', `Bearer ${userToken}`);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        events: [
          {
            id: Number(rockInsert.lastInsertRowid),
            eventCode: 'EVT-ROCK',
            name: 'Summer Rock Concert',
            venue: 'Main Arena',
            category: 'concert',
            dateTime: rockDateTime,
            ticketPrice: 75,
            seatsAvailable: 150,
          },
        ],
      });
    });

    it('returns 200 with only upcoming events matching the venue query (case-insensitive partial match)', async () => {
      const app = createApp(db, { jwtSecret: TEST_JWT_SECRET });
      const userToken = jwt.sign({ userId: 1, role: 'user' }, TEST_JWT_SECRET, {
        expiresIn: '1h',
      });

      const arenaDateTime = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      const hallDateTime = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();

      const insertEvent = db.prepare(
        `INSERT INTO events (
          event_code, name, venue, category, date_time, ticket_price, seats_available
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      );

      const arenaInsert = insertEvent.run(
        'EVT-ARENA',
        'Summer Rock Concert',
        'Main Arena',
        'concert',
        arenaDateTime,
        75,
        150
      );

      insertEvent.run(
        'EVT-HALL',
        'Classical Night',
        'City Hall',
        'concert',
        hallDateTime,
        90,
        100
      );

      const response = await request(app)
        .get('/api/events/search?venue=arena')
        .set('Authorization', `Bearer ${userToken}`);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        events: [
          {
            id: Number(arenaInsert.lastInsertRowid),
            eventCode: 'EVT-ARENA',
            name: 'Summer Rock Concert',
            venue: 'Main Arena',
            category: 'concert',
            dateTime: arenaDateTime,
            ticketPrice: 75,
            seatsAvailable: 150,
          },
        ],
      });
    });

    it('returns 200 with only upcoming events within the requested startDate and endDate range', async () => {
      const app = createApp(db, { jwtSecret: TEST_JWT_SECRET });
      const userToken = jwt.sign({ userId: 1, role: 'user' }, TEST_JWT_SECRET, {
        expiresIn: '1h',
      });

      const dayMs = 24 * 60 * 60 * 1000;
      const now = Date.now();
      const earlyDateTime = new Date(now + dayMs).toISOString();
      const inRangeDateTime = new Date(now + 3 * dayMs).toISOString();
      const lateDateTime = new Date(now + 7 * dayMs).toISOString();

      const insertEvent = db.prepare(
        `INSERT INTO events (
          event_code, name, venue, category, date_time, ticket_price, seats_available
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      );

      insertEvent.run(
        'EVT-EARLY',
        'Early Concert',
        'Small Club',
        'concert',
        earlyDateTime,
        40,
        50
      );

      const inRangeInsert = insertEvent.run(
        'EVT-IN-RANGE',
        'Midweek Conference',
        'City Hall',
        'conference',
        inRangeDateTime,
        75,
        150
      );

      insertEvent.run(
        'EVT-LATE',
        'Next Week Match',
        'Main Stadium',
        'sports',
        lateDateTime,
        90,
        200
      );

      const startDate = new Date(now + 2 * dayMs).toISOString();
      const endDate = new Date(now + 5 * dayMs).toISOString();

      const response = await request(app)
        .get(
          `/api/events/search?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`
        )
        .set('Authorization', `Bearer ${userToken}`);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        events: [
          {
            id: Number(inRangeInsert.lastInsertRowid),
            eventCode: 'EVT-IN-RANGE',
            name: 'Midweek Conference',
            venue: 'City Hall',
            category: 'conference',
            dateTime: inRangeDateTime,
            ticketPrice: 75,
            seatsAvailable: 150,
          },
        ],
      });
    });

    it('returns 200 with only upcoming events within the inclusive minPrice and maxPrice range', async () => {
      const app = createApp(db, { jwtSecret: TEST_JWT_SECRET });
      const userToken = jwt.sign({ userId: 1, role: 'user' }, TEST_JWT_SECRET, {
        expiresIn: '1h',
      });

      const dayMs = 24 * 60 * 60 * 1000;
      const now = Date.now();
      const cheapDateTime = new Date(now + dayMs).toISOString();
      const midPriceDateTime = new Date(now + 2 * dayMs).toISOString();
      const expensiveDateTime = new Date(now + 3 * dayMs).toISOString();

      const insertEvent = db.prepare(
        `INSERT INTO events (
          event_code, name, venue, category, date_time, ticket_price, seats_available
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      );

      insertEvent.run(
        'EVT-CHEAP',
        'Indie Acoustic Set',
        'Small Club',
        'concert',
        cheapDateTime,
        25,
        60
      );

      const midPriceInsert = insertEvent.run(
        'EVT-MID-PRICE',
        'City Jazz Night',
        'Blue Note Hall',
        'concert',
        midPriceDateTime,
        60,
        120
      );

      insertEvent.run(
        'EVT-EXPENSIVE',
        'VIP Gala Show',
        'Grand Theater',
        'theatre',
        expensiveDateTime,
        150,
        40
      );

      const response = await request(app)
        .get('/api/events/search?minPrice=50&maxPrice=100')
        .set('Authorization', `Bearer ${userToken}`);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        events: [
          {
            id: Number(midPriceInsert.lastInsertRowid),
            eventCode: 'EVT-MID-PRICE',
            name: 'City Jazz Night',
            venue: 'Blue Note Hall',
            category: 'concert',
            dateTime: midPriceDateTime,
            ticketPrice: 60,
            seatsAvailable: 120,
          },
        ],
      });
    });

    it('includes exact price boundaries and supports using minPrice or maxPrice alone', async () => {
      const app = createApp(db, { jwtSecret: TEST_JWT_SECRET });
      const userToken = jwt.sign({ userId: 1, role: 'user' }, TEST_JWT_SECRET, {
        expiresIn: '1h',
      });

      const dayMs = 24 * 60 * 60 * 1000;
      const now = Date.now();
      const belowDateTime = new Date(now + dayMs).toISOString();
      const minEdgeDateTime = new Date(now + 2 * dayMs).toISOString();
      const maxEdgeDateTime = new Date(now + 3 * dayMs).toISOString();
      const aboveDateTime = new Date(now + 4 * dayMs).toISOString();

      const insertEvent = db.prepare(
        `INSERT INTO events (
          event_code, name, venue, category, date_time, ticket_price, seats_available
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      );

      const belowInsert = insertEvent.run(
        'EVT-BELOW',
        'Budget Show',
        'Club A',
        'concert',
        belowDateTime,
        49.99,
        50
      );
      const minEdgeInsert = insertEvent.run(
        'EVT-MIN-EDGE',
        'Min Edge Show',
        'Club B',
        'concert',
        minEdgeDateTime,
        50,
        50
      );
      const maxEdgeInsert = insertEvent.run(
        'EVT-MAX-EDGE',
        'Max Edge Show',
        'Club C',
        'concert',
        maxEdgeDateTime,
        100,
        50
      );
      const aboveInsert = insertEvent.run(
        'EVT-ABOVE',
        'Premium Show',
        'Club D',
        'concert',
        aboveDateTime,
        100.01,
        50
      );

      const rangeResponse = await request(app)
        .get('/api/events/search?minPrice=50&maxPrice=100')
        .set('Authorization', `Bearer ${userToken}`);

      expect(rangeResponse.status).toBe(200);
      expect(rangeResponse.body.events.map((event: { id: number }) => event.id)).toEqual([
        Number(minEdgeInsert.lastInsertRowid),
        Number(maxEdgeInsert.lastInsertRowid),
      ]);

      const minOnlyResponse = await request(app)
        .get('/api/events/search?minPrice=100')
        .set('Authorization', `Bearer ${userToken}`);

      expect(minOnlyResponse.status).toBe(200);
      expect(minOnlyResponse.body.events.map((event: { id: number }) => event.id)).toEqual([
        Number(maxEdgeInsert.lastInsertRowid),
        Number(aboveInsert.lastInsertRowid),
      ]);

      const maxOnlyResponse = await request(app)
        .get('/api/events/search?maxPrice=50')
        .set('Authorization', `Bearer ${userToken}`);

      expect(maxOnlyResponse.status).toBe(200);
      expect(maxOnlyResponse.body.events.map((event: { id: number }) => event.id)).toEqual([
        Number(belowInsert.lastInsertRowid),
        Number(minEdgeInsert.lastInsertRowid),
      ]);
    });

    it('returns 400 when minPrice or maxPrice is not a finite non-negative number', async () => {
      const app = createApp(db, { jwtSecret: TEST_JWT_SECRET });
      const userToken = jwt.sign({ userId: 1, role: 'user' }, TEST_JWT_SECRET, {
        expiresIn: '1h',
      });

      db.prepare(
        `INSERT INTO events (
          event_code, name, venue, category, date_time, ticket_price, seats_available
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(
        'EVT-VALID',
        'Valid Event',
        'Main Hall',
        'concert',
        new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        50,
        100
      );

      const invalidQueries = [
        'minPrice=abc',
        'maxPrice=-10',
        'minPrice=Infinity',
        'maxPrice=%20%20',
      ];

      for (const query of invalidQueries) {
        const response = await request(app)
          .get(`/api/events/search?${query}`)
          .set('Authorization', `Bearer ${userToken}`);

        expect(response.status).toBe(400);
        expect(response.body).toEqual({
          error: 'minPrice and maxPrice must be non-negative numbers',
        });
      }
    });
  });

  describe('PUT /api/events/:id', () => {
    it('updates all fields of an existing event in place and returns 200 when an admin sends valid details', async () => {
      const app = createApp(db, { jwtSecret: TEST_JWT_SECRET });
      const adminToken = jwt.sign({ userId: 1, role: 'admin' }, TEST_JWT_SECRET, {
        expiresIn: '1h',
      });

      const inserted = db
        .prepare(
          `INSERT INTO events (
            event_code, name, venue, category, date_time, ticket_price, seats_available
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          'EVT-101',
          'Tech Conference',
          'City Hall',
          'conference',
          '2027-06-15T10:00:00.000Z',
          50,
          100
        );

      const eventId = Number(inserted.lastInsertRowid);
      const updatedPayload = {
        eventCode: 'EVT-101-UPD',
        name: 'Updated Tech Summit',
        venue: 'Grand Convention Center',
        category: 'conference',
        dateTime: '2027-07-20T14:30:00.000Z',
        ticketPrice: 85,
        seatsAvailable: 250,
      };

      const response = await request(app)
        .put(`/api/events/${eventId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send(updatedPayload);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        event: {
          id: eventId,
          ...updatedPayload,
        },
      });

      const savedEvent = db
        .prepare(
          'SELECT id, event_code, name, venue, category, date_time, ticket_price, seats_available FROM events WHERE id = ?'
        )
        .get(eventId) as EventRow | undefined;

      expect(savedEvent).toEqual({
        id: eventId,
        event_code: 'EVT-101-UPD',
        name: 'Updated Tech Summit',
        venue: 'Grand Convention Center',
        category: 'conference',
        date_time: '2027-07-20T14:30:00.000Z',
        ticket_price: 85,
        seats_available: 250,
      });

      const countRow = db
        .prepare('SELECT COUNT(*) AS count FROM events')
        .get() as { count: number };
      expect(countRow.count).toBe(1);
    });
  });

  describe('DELETE /api/events/:id', () => {
    it('deletes an existing event from SQLite and returns 200 when requested by an admin', async () => {
      const app = createApp(db, { jwtSecret: TEST_JWT_SECRET });
      const adminToken = jwt.sign({ userId: 1, role: 'admin' }, TEST_JWT_SECRET, {
        expiresIn: '1h',
      });

      const inserted = db
        .prepare(
          `INSERT INTO events (
            event_code, name, venue, category, date_time, ticket_price, seats_available
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          'EVT-101',
          'Tech Conference',
          'City Hall',
          'conference',
          '2027-06-15T10:00:00.000Z',
          50,
          100
        );

      const eventId = Number(inserted.lastInsertRowid);

      const response = await request(app)
        .delete(`/api/events/${eventId}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ message: 'Event deleted' });

      const deletedRow = db.prepare('SELECT id FROM events WHERE id = ?').get(eventId);
      expect(deletedRow).toBeUndefined();

      const countRow = db
        .prepare('SELECT COUNT(*) AS count FROM events')
        .get() as { count: number };
      expect(countRow.count).toBe(0);
    });
  });

  describe('POST /api/events/:id/add-seats', () => {
    function insertSampleEvent(): number {
      const inserted = db
        .prepare(
          `INSERT INTO events (
            event_code, name, venue, category, date_time, ticket_price, seats_available
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          'EVT-101',
          'Tech Conference',
          'City Hall',
          'conference',
          '2027-06-15T10:00:00.000Z',
          50,
          100
        );

      return Number(inserted.lastInsertRowid);
    }

    it('adds seats to an existing event, persists the new count in SQLite, and returns 200 when requested by an admin', async () => {
      const app = createApp(db, { jwtSecret: TEST_JWT_SECRET });
      const adminToken = jwt.sign({ userId: 1, role: 'admin' }, TEST_JWT_SECRET, {
        expiresIn: '1h',
      });

      const eventId = insertSampleEvent();

      const response = await request(app)
        .post(`/api/events/${eventId}/add-seats`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ seats: 50 });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        event: {
          id: eventId,
          eventCode: 'EVT-101',
          name: 'Tech Conference',
          venue: 'City Hall',
          category: 'conference',
          dateTime: '2027-06-15T10:00:00.000Z',
          ticketPrice: 50,
          seatsAvailable: 150,
        },
      });

      const savedRow = db
        .prepare('SELECT seats_available FROM events WHERE id = ?')
        .get(eventId) as { seats_available: number } | undefined;
      expect(savedRow).toEqual({ seats_available: 150 });
    });

    it('returns 401 and leaves seats unchanged when requesting without a token', async () => {
      const app = createApp(db, { jwtSecret: TEST_JWT_SECRET });
      const eventId = insertSampleEvent();

      const response = await request(app)
        .post(`/api/events/${eventId}/add-seats`)
        .send({ seats: 50 });

      expect(response.status).toBe(401);
      expect(response.body).toEqual({ error: 'Authentication required' });

      const savedRow = db
        .prepare('SELECT seats_available FROM events WHERE id = ?')
        .get(eventId) as { seats_available: number };
      expect(savedRow.seats_available).toBe(100);
    });

    it('returns 403 and leaves seats unchanged when requested by a non-admin user', async () => {
      const app = createApp(db, { jwtSecret: TEST_JWT_SECRET });
      const userToken = jwt.sign({ userId: 2, role: 'user' }, TEST_JWT_SECRET, {
        expiresIn: '1h',
      });
      const eventId = insertSampleEvent();

      const response = await request(app)
        .post(`/api/events/${eventId}/add-seats`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ seats: 50 });

      expect(response.status).toBe(403);
      expect(response.body).toEqual({ error: 'Admin access required' });

      const savedRow = db
        .prepare('SELECT seats_available FROM events WHERE id = ?')
        .get(eventId) as { seats_available: number };
      expect(savedRow.seats_available).toBe(100);
    });

    it('returns 400 and leaves seats unchanged when seats is missing, zero, negative, decimal, or a string', async () => {
      const app = createApp(db, { jwtSecret: TEST_JWT_SECRET });
      const adminToken = jwt.sign({ userId: 1, role: 'admin' }, TEST_JWT_SECRET, {
        expiresIn: '1h',
      });
      const eventId = insertSampleEvent();

      const invalidPayloads: unknown[] = [
        {},
        { seats: 0 },
        { seats: -10 },
        { seats: 12.5 },
        { seats: '50' },
      ];

      for (const payload of invalidPayloads) {
        const response = await request(app)
          .post(`/api/events/${eventId}/add-seats`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send(payload as Record<string, unknown>);

        expect(response.status).toBe(400);
        expect(response.body).toEqual({
          error: 'Seats must be a positive whole number',
        });
      }

      const savedRow = db
        .prepare('SELECT seats_available FROM events WHERE id = ?')
        .get(eventId) as { seats_available: number };
      expect(savedRow.seats_available).toBe(100);
    });

    it('returns 400 for an invalid event ID and 404 when the event does not exist', async () => {
      const app = createApp(db, { jwtSecret: TEST_JWT_SECRET });
      const adminToken = jwt.sign({ userId: 1, role: 'admin' }, TEST_JWT_SECRET, {
        expiresIn: '1h',
      });

      const invalidIdResponse = await request(app)
        .post('/api/events/abc/add-seats')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ seats: 50 });

      expect(invalidIdResponse.status).toBe(400);
      expect(invalidIdResponse.body).toEqual({ error: 'Invalid event ID' });

      const missingEventResponse = await request(app)
        .post('/api/events/99999/add-seats')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ seats: 50 });

      expect(missingEventResponse.status).toBe(404);
      expect(missingEventResponse.body).toEqual({ error: 'Event not found' });
    });
  });
});
