# Incubyte Event Ticket Booking System

A full-stack Event Ticket Booking System built test-first using a strict **Red–Green–Refactor** workflow with a RESTful Express + SQLite backend API and a React + TypeScript + Tailwind CSS single-page application.

---

## Implemented Features & Business Rules

### Backend API (`backend/`)
- **Persistent File-Based SQLite Storage ([db.ts](./backend/src/db.ts)):**
  - Stores `users`, `events`, and `bookings` with `PRAGMA foreign_keys = ON`, unique email and `event_code` constraints, positive ticket checks, and `confirmed` / `cancelled` booking status constraints.
- **Authentication & Authorization ([app.ts](./backend/src/app.ts), [auth.ts](./backend/src/middleware/auth.ts)):**
  - `POST /api/auth/register`: Validates required non-blank fields, hashes passwords with `bcryptjs`, rejects duplicate emails (`409`), and always assigns role `"user"`.
  - `POST /api/auth/login`: Verifies credentials with `bcryptjs`, returns HTTP `200` with `{ token, user }` (24h JWT containing `userId` and `role`), and returns a generic `401` on wrong password or unknown email.
  - Bearer JWT middleware (`requireAuth` and `requireAdmin`) protects all event, booking, and admin routes.
- **Event Management & Search:**
  - `POST /api/events` (Admin only): Validates event fields, enforces unique `eventCode` (`409`), persists to SQLite, returns `201`.
  - `GET /api/events` (Authenticated): Lists upcoming events (`date_time > now`), sorted soonest-first.
  - `GET /api/events/search` (Authenticated): Filters upcoming events using bound SQL parameters by `category`, `name` (case-insensitive partial match), `venue` (case-insensitive partial match), `startDate`/`endDate` (inclusive ISO timestamps or `YYYY-MM-DD` UTC day bounds), and `minPrice`/`maxPrice` (inclusive non-negative numbers with `400` validation).
  - `PUT /api/events/:id` (Admin only): Full-replacement update validating ID, required fields, `404` missing ID, and `409` duplicate `eventCode`.
  - `DELETE /api/events/:id` (Admin only): Deletes an event by ID (`400` invalid ID, `404` missing ID).
  - `POST /api/events/:id/add-seats` (Admin only): Validates positive whole-number `seats` and atomically increments `seats_available`.
- **Bookings & Cancellation:**
  - `POST /api/events/:id/book` (Authenticated): Validates positive integer `tickets`, checks event existence/upcoming status/available seats inside an immediate SQLite transaction (`BEGIN IMMEDIATE`) to prevent overselling, decrements `seats_available`, snapshots `unitPrice` and `totalPrice`, and returns `201 { booking, event }`.
  - `GET /api/bookings/me` (Authenticated): Returns only the logged-in user's bookings joined with event details, sorted newest-first, preserving historical `unitPrice` and `totalPrice`.
  - `POST /api/bookings/:id/cancel` (Authenticated owner only): Verifies ownership (`403` for non-owners), confirmed status (prevents double cancellation), and that the event has not started, then atomically marks the booking `cancelled` and restores `seats_available`.

### Frontend Application (`frontend/`)
- **Auth & Session Persistence:** Login and Register tabs with inline validation, API error handling, post-registration automatic login (with sign-in fallback message if auto-login fails), `localStorage` session restore, user name/role badge, and Logout.
- **Events Dashboard & Search:** Loads upcoming events, provides a submit-driven multi-filter form (`name`, `venue`, free-text `category`, `startDate`, `endDate`, `minPrice`, `maxPrice`) with `Clear filters`, and renders loading, error, empty, and card grid states.
- **Ticket Booking & My Bookings:** Lets users book ticket quantities with live seat updates, disables booking on sold-out or already-started events, lists user bookings with saved price snapshots and status badges, and enables cancellation only on upcoming `confirmed` bookings.
- **Admin Dashboard:** Hidden from regular users; lets admins create and edit events (converting browser `datetime-local` values to/from UTC ISO-8601), add seats inline, and delete events via two-step inline confirmation.

---

## Tech Stack

- **Backend:** Node.js, TypeScript, Express 5, `better-sqlite3`, `bcryptjs`, `jsonwebtoken`, `dotenv`, Vitest, Supertest
- **Frontend:** React 19, Vite, TypeScript, Tailwind CSS v4, Vitest, React Testing Library

---

## Project Structure

```text
.
├── backend/
│   ├── .env.example
│   ├── package.json
│   ├── src/
│   │   ├── middleware/auth.ts
│   │   ├── app.ts
│   │   ├── db.ts
│   │   ├── seedAdmin.ts
│   │   ├── seedAdminCli.ts
│   │   └── server.ts
│   └── tests/
├── frontend/
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   ├── vite.config.ts
│   └── src/
│       ├── components/
│       ├── context/AuthContext.tsx
│       ├── lib/
│       ├── tests/
│       └── types/api.ts
├── TEST_REPORT.md
└── README.md
```

---

## Local Setup & Running the Application

### 1. Backend Setup (`backend/`)

```bash
cd backend
npm install
cp .env.example .env
```

Edit `backend/.env` and set a local `JWT_SECRET` (do not commit `.env`):

```env
PORT=4000
DATABASE_PATH=./data/dev.sqlite
JWT_SECRET=your-local-development-secret
CORS_ORIGIN=http://localhost:5173
```

Start the backend development server (listens on `http://localhost:4000` by default):

```bash
npm run dev
```

#### Local Admin Seeding (Development Only)

Public signup (`POST /api/auth/register`) always creates `"user"` accounts. To create an `"admin"` account in your local SQLite database using the idempotent CLI wrapper ([seedAdminCli.ts](./backend/src/seedAdminCli.ts)):

1. Provide `ADMIN_EMAIL` and `ADMIN_PASSWORD` (and optionally `ADMIN_NAME`) in `backend/.env` or pass them inline for the command—never commit real credentials.
2. Run from `backend/`:

```bash
ADMIN_NAME="Local Admin" ADMIN_EMAIL="admin@example.com" ADMIN_PASSWORD="<choose-a-local-password>" npm run seed:admin
```

The script refuses to overwrite or promote an existing regular user and prints only non-secret status output (`Admin user created` or `Admin user already exists`).

### 2. Frontend Setup (`frontend/`)

```bash
cd frontend
npm install
```

In local development, `frontend/vite.config.ts` proxies `/api/*` requests to `http://localhost:4000`, so no `.env` file is required. For separate deployments, copy `frontend/.env.example` and configure `VITE_API_BASE_URL`.

Start the frontend development server (opens on `http://localhost:5173`):

```bash
npm run dev
```

---

## Deploying to Render

Deploy the backend and frontend as two separate Render services backed by a Render Persistent Disk for SQLite.

### 1. Backend — Render Web Service
- **Root Directory:** `backend`
- **Build Command:** `npm install --include=dev && npm run build`
- **Start Command:** `npm start`
- **Health Check Path:** `/api/health`
- **Persistent Disk:** Attach a mounted disk (for example, mount path `/var/data`)
- **Required Environment Variables:**
  - `NODE_ENV` — `production`
  - `JWT_SECRET` — strong random secret for signing JWTs
  - `DATABASE_PATH` — SQLite file inside the persistent mount (for example, `/var/data/ticket-booking.sqlite`)
  - `CORS_ORIGIN` — exact deployed frontend origin without trailing slash (for example, `https://<your-frontend>.onrender.com`)

To create an admin account on the deployed database from the Render Web Service **Shell** (in `backend/`), set `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and optional `ADMIN_NAME`, then run:

```bash
npm run seed:admin:prod
```

### 2. Frontend — Render Static Site
- **Root Directory:** `frontend`
- **Build Command:** `npm install --include=dev && npm run build`
- **Publish Directory:** `dist`
- **Required Environment Variables:**
  - `VITE_API_BASE_URL` — deployed backend Web Service URL without trailing slash (for example, `https://<your-backend>.onrender.com`)

---

## Tests & Builds

Detailed command outputs and per-suite counts are recorded in [TEST_REPORT.md](./TEST_REPORT.md).

```bash
# Backend build and full test suite (from backend/)
npm run build
npm test

# Frontend build and full test suite (from frontend/)
npm run build
npm test
```

Latest verified totals:
- **Backend:** `7` test files passed, `52` tests passed (`tsc` build exited `0`).
- **Frontend:** `5` test files passed, `31` tests passed (`tsc --noEmit && vite build` exited `0`).

---

## Screenshots

End-to-end walkthrough captures of the customer and admin flows running against the local backend and SQLite database:

### Authentication Screen
![clockiticketing Authentication Screen](screenshots/01-auth-screen.png)

### Customer Events Search & Filtering
![Filtered Events Search Results](screenshots/02-events-search.png)

### Ticket Booking & Updated Seat Count
![Booking Confirmation and Updated Seats](screenshots/03-booking-confirmation.png)

### My Bookings (Confirmed & Cancelled)
![My Bookings Confirmed and Cancelled](screenshots/04-my-bookings.png)

### Admin Event Management & Seat Inventory
![Admin Event Management](screenshots/05-admin-management.png)

### Admin Inline Delete Confirmation
![Admin Delete Confirmation](screenshots/06-admin-delete-confirmation.png)

---

## Prompt History

The main interactive Antigravity conversation export is archived in [antigravity-conversation.md](./prompts/antigravity-conversation.md) (five helper-agent subagent sessions could not be accessed from the agent sandbox and are not included).

---

## My AI Usage

### AI Tool Used
- **Antigravity** (AI coding assistant)

### How I Used AI
- **Requirements Breakdown & Architecture:** Translated the assessment specification into a step-by-step backend and frontend milestone plan, SQLite schema design (`users`, `events`, `bookings`), and API contract choices (such as inclusive query bounds, `{ booking, event }` mutation responses, and the Vite `/api` dev proxy).
- **Strict Red–Green–Refactor Backend TDD:** For each endpoint, I first asked the AI to propose one focused test case for approval, added the test to verify the expected Red failure, implemented the minimal Green production code, ran `npm test` and `npm run build`, and committed each phase cleanly with `Co-authored-by: Antigravity <AI@users.noreply.github.com>` trailers.
- **Concurrency & Domain Edge Cases:** Used the AI to design SQLite `BEGIN IMMEDIATE` transactions for booking and cancellation, prevent double-cancellation seat restoration, snapshot ticket prices at booking time, enforce idempotent local admin seeding, and handle browser `datetime-local` to UTC ISO-8601 conversions.
- **Frontend Milestones & Component Tests:** Built the React + Tailwind UI incrementally across Auth, Events Search, Bookings/Cancellation, and Admin management, accompanied by Vitest + React Testing Library tests mocking `fetch`.

### Reflection on Workflow Impact
- Working strictly test-first kept every commit focused and easy to audit.
- Having the AI verify Red failures before writing production logic helped catch contract details early (such as SQLite foreign keys during test seeding, HTML5 `<form noValidate>` handling for negative-price tests, and reusing `fetch` response objects cleanly in tests), while I remained responsible for reviewing requirements, approving every behavior choice, and confirming all test and build checks passed.
