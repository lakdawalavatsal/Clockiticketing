# Test & Build Verification Report

This report records the actual verified build and test results run across both `backend/` and `frontend/` after Milestone 4 completion.

---

## Summary

| Workspace | Check | Command | Result | Scope / Counts |
| --- | --- | --- | --- | --- |
| `backend/` | TypeScript Build | `npm run build` (`tsc`) | Passed (exit `0`) | Compiles `backend/src/` to `backend/dist/` |
| `backend/` | Automated Test Suite | `npm test` (`vitest run`) | Passed (exit `0`) | **6 test files passed, 49 tests passed** |
| `frontend/` | TypeScript + Vite Build | `npm run build` (`tsc --noEmit && vite build`) | Passed (exit `0`) | **37 modules transformed**, `dist/` bundle generated |
| `frontend/` | Automated Test Suite | `npm test` (`vitest run`) | Passed (exit `0`) | **4 test files passed, 17 tests passed** |
| **Total** | **All Automated Tests** | — | **Passed** | **10 test files passed, 66 tests passed** |

---

## Backend Verification (`cd backend`)

### Build Output (`npm run build`)

```text
> backend@1.0.0 build
> tsc
```

Exit code: `0`.

### Test Output (`npm test`)

Ran Vitest against isolated temporary file-based SQLite databases on disk with Express + Supertest.

```text
 RUN  v4.1.12 /Users/09mobile/Downloads/TICKET BOOKING SYSTEM /backend

 ✓ tests/authMiddleware.test.ts (4 tests) 33ms
 ✓ tests/health.test.ts (1 test) 20ms
 ✓ tests/bookings.test.ts (15 tests) 117ms
 ✓ tests/events.test.ts (21 tests) 122ms
 ✓ tests/seedAdmin.test.ts (3 tests) 337ms
 ✓ tests/auth.test.ts (5 tests) 534ms

 Test Files  6 passed (6)
      Tests  49 passed (49)
   Duration  895ms (transform 405ms, setup 0ms, import 1.19s, tests 1.16s, environment 0ms)
```

#### Backend Test Breakdown
- `tests/health.test.ts` (**1 test**): `GET /api/health` with file-based SQLite.
- `tests/authMiddleware.test.ts` (**4 tests**): missing Bearer token (`401`), non-admin token (`403`), malformed/expired/wrong-secret JWT (`401`), valid admin token (`200` + `req.user`).
- `tests/auth.test.ts` (**5 tests**): registration (`201`, bcrypt hash, no password returned), duplicate email (`409`), field validation (`400`), login with JWT (`200`), invalid login generic error (`401`).
- `tests/seedAdmin.test.ts` (**3 tests**): admin creation with bcrypt hash, idempotent repeat calls, refusal to promote existing regular users.
- `tests/events.test.ts` (**21 tests**): `POST /api/events` (`401`, `403`, `201`, `409`, `400`), `GET /api/events` (`200`, `401`), `GET /api/events/search` (category, name, venue, date range, inclusive/single-bound/invalid price range), `PUT /api/events/:id`, `DELETE /api/events/:id`, `POST /api/events/:id/add-seats` (`200`, `401`, `403`, `400`, `404`).
- `tests/bookings.test.ts` (**15 tests**): `POST /api/events/:id/book` (booking + seat decrement + price snapshot, `401`, invalid tickets, past event, insufficient seats, invalid/unknown ID, price-lock preservation), `GET /api/bookings/me` (user isolation + newest-first ordering + nested event details, `401`), `POST /api/bookings/:id/cancel` (cancellation + seat restoration, `401`, `403`, started event `400`, double-cancel prevention `400`, invalid/unknown ID).

---

## Frontend Verification (`cd frontend`)

### Build Output (`npm run build`)

```text
> frontend@1.0.0 build
> tsc --noEmit && vite build

vite v6.4.6 building for production...
✓ 37 modules transformed.
dist/index.html                   0.47 kB │ gzip:  0.31 kB
dist/assets/index-9nc2AbD-.css   20.83 kB │ gzip:  4.74 kB
dist/assets/index-Bvsgd5FF.js   261.95 kB │ gzip: 77.58 kB
✓ built in 514ms
```

Exit code: `0`.

### Test Output (`npm test`)

Ran Vitest + React Testing Library in `jsdom` with mocked `fetch` API responses.

```text
 RUN  v3.2.7 /Users/09mobile/Downloads/TICKET BOOKING SYSTEM /frontend

 ✓ src/tests/bookings.test.tsx (3 tests) 164ms
 ✓ src/tests/auth.test.tsx (4 tests) 554ms
 ✓ src/tests/events.test.tsx (6 tests) 640ms
 ✓ src/tests/admin.test.tsx (4 tests) 891ms

 Test Files  4 passed (4)
      Tests  17 passed (17)
   Duration  1.74s (transform 227ms, setup 538ms, collect 469ms, tests 2.25s, environment 1.54s, prepare 210ms)
```

#### Frontend Test Breakdown
- `src/tests/auth.test.tsx` (**4 tests**): registration + automatic login + session persistence + non-admin nav, auto-login failure fallback message, inline validation & login API error display, admin nav + session restore + logout.
- `src/tests/events.test.tsx` (**6 tests**): loading state + Bearer auth + cards, multi-filter search with free-text category and omitted blanks, clearing filters, empty search & API error states, booking tickets + seat update, sold-out/past event disabled controls + booking errors.
- `src/tests/bookings.test.tsx` (**3 tests**): loading `GET /api/bookings/me` + cancellation eligibility (`confirmed` upcoming only), cancelling booking + restored seats, empty booking history + cancellation error alert.
- `src/tests/admin.test.tsx` (**4 tests**): admin-only navigation & view rendering, browser `datetime-local` <-> UTC ISO conversion, event form validation + creation + `409` duplicate-code error, editing event + adding seats + two-step delete confirmation.
