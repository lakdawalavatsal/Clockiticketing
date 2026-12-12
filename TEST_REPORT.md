# Test & Build Verification Report

This report records the actual verified build and test results run across both `backend/` and `frontend/` covering all backend endpoints, the `clockiticketing` frontend experience, and Render deployment configuration.

---

## Summary

| Workspace | Check | Command | Result | Scope / Counts |
| --- | --- | --- | --- | --- |
| `backend/` | TypeScript Build | `npm run build` (`tsc`) | Passed (exit `0`) | Compiles `backend/src/` to `backend/dist/` |
| `backend/` | Automated Test Suite | `npm test` (`vitest run`) | Passed (exit `0`) | **7 test files passed, 52 tests passed** |
| `frontend/` | TypeScript + Vite Build | `npm run build` (`tsc --noEmit && vite build`) | Passed (exit `0`) | **44 modules transformed**, `dist/` bundle generated |
| `frontend/` | Automated Test Suite | `npm test` (`vitest run`) | Passed (exit `0`) | **5 test files passed, 31 tests passed** |
| **Total** | **All Automated Tests** | — | **Passed** | **12 test files passed, 83 tests passed** |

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

 ✓ tests/health.test.ts (1 test) 29ms
 ✓ tests/authMiddleware.test.ts (4 tests) 44ms
 ✓ tests/deploy.test.ts (3 tests) 37ms
 ✓ tests/bookings.test.ts (15 tests) 98ms
 ✓ tests/events.test.ts (21 tests) 123ms
 ✓ tests/seedAdmin.test.ts (3 tests) 375ms
 ✓ tests/auth.test.ts (5 tests) 544ms

 Test Files  7 passed (7)
      Tests  52 passed (52)
   Duration  937ms (transform 388ms, setup 0ms, import 1.47s, tests 1.25s, environment 0ms)
```

#### Backend Test Breakdown
- `tests/health.test.ts` (**1 test**): `GET /api/health` with file-based SQLite.
- `tests/authMiddleware.test.ts` (**4 tests**): missing Bearer token (`401`), non-admin token (`403`), malformed/expired/wrong-secret JWT (`401`), valid admin token (`200` + `req.user`).
- `tests/deploy.test.ts` (**3 tests**): `parseCorsOrigins`/`loadServerConfig` parsing, recursive directory creation and persistence across reopen for mounted SQLite `DATABASE_PATH`, and `CORS_ORIGIN` enforcement (allowing matching origins + preflight `204`, rejecting disallowed origins with `403`, passing no-`Origin` health checks).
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
✓ 44 modules transformed.
dist/index.html                   0.48 kB │ gzip:  0.33 kB
dist/assets/index-DHS8yTwY.css   31.70 kB │ gzip:  6.36 kB
dist/assets/index-C8X9Cpxw.js   288.57 kB │ gzip: 83.22 kB
✓ built in 577ms
```

Exit code: `0`.

### Test Output (`npm test`)

Ran Vitest + React Testing Library in `jsdom` with mocked `fetch` API responses.

```text
 RUN  v3.2.7 /Users/09mobile/Downloads/TICKET BOOKING SYSTEM /frontend

 ✓ src/tests/api.test.ts (2 tests) 13ms
 ✓ src/tests/bookings.test.tsx (3 tests) 278ms
 ✓ src/tests/auth.test.tsx (4 tests) 590ms
 ✓ src/tests/admin.test.tsx (5 tests) 1039ms
 ✓ src/tests/events.test.tsx (17 tests) 1717ms

 Test Files  5 passed (5)
      Tests  31 passed (31)
   Start at  23:28:42
   Duration  2.82s (transform 384ms, setup 731ms, collect 990ms, tests 3.64s, environment 2.45s, prepare 341ms)
```

#### Frontend Test Breakdown
- `src/tests/api.test.ts` (**2 tests**): `VITE_API_BASE_URL` whitespace/trailing-slash normalization and `fetchUpcomingEvents` calling the configured deployed backend origin.
- `src/tests/auth.test.tsx` (**4 tests**): `clockiticketing` branding, registration + automatic login + session persistence + non-admin nav, auto-login failure fallback message, inline validation & login API error display, admin nav + session restore + logout.
- `src/tests/events.test.tsx` (**17 tests**): loading state + Bearer auth + cards, expandable search popover (click/focus/`Close`/`Escape`/outside click/`Enter`/multi-filter/`Clear filters`), empty search & API error states, responsive mobile search placeholder, Event Details dialog (open, details, booking handoff, `Close`/`Escape`/backdrop focus restoration), two-step Booking Review & Confirm flow (no premature API call, `Go back`, single submit + pending state + receipt + `Open My Bookings`, retryable network/API errors), sold-out/past event disabled controls, Featured events marquee (hover/focus pause, `aria-hidden` non-focusable duplicates, `prefers-reduced-motion` static mode), AI event cover mappings (`EVT-ROCK-1`, `EVT-TECH-2`, `EVT-JAZZ-3`) + branded fallback, and standalone `Featured Posters`.
- `src/tests/bookings.test.tsx` (**3 tests**): loading `GET /api/bookings/me` + cancellation eligibility (`confirmed` upcoming only), cancelling booking + restored seats, empty booking history + cancellation error alert.
- `src/tests/admin.test.tsx` (**5 tests**): admin-only navigation & view rendering, browser `datetime-local` <-> UTC ISO conversion, event form validation + creation + `409` duplicate-code error, editing event + adding seats + two-step delete confirmation, and `Edit Event` scroll-into-view (`scroll-mt-24`) respecting `prefers-reduced-motion`.
