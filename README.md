# Live event ticketing

## Run it

You need Docker. From a clean clone:

```bash
cp .env.example .env
docker compose up
```

This starts Postgres, Redis, the API, the worker and the web app. A one-off `migrate` container applies the migrations and loads the seed first, and the API waits for it.

### Test users

| Role | User name | Email | Password |
| --- | --- | --- | --- |
| Customer | `customer` | customer@example.com | `12345678` |
| Organizer | `organizer` | organizer@example.com | `12345678` |

## Tests

```bash
cd api && yarn test:all
```

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    W[React web app]
  end
  subgraph Backend
    A[NestJS API<br/>REST + Socket.IO]
    K[Worker<br/>BullMQ jobs]
    G[Fake gateway<br/>inside the API]
  end
  subgraph Storage
    P[(PostgreSQL)]
    R[(Redis)]
  end

  W -- "REST: holds, pay, cancel, reports" --> A
  W <-- "WebSocket: seat changes" --> A
  A -- "bookings, claims, payments" --> P
  A -- "rate limit, seat map version, pub/sub" --> R
  A -- "queue: expire hold, make tickets" --> R
  R -- jobs --> K
  K -- "expire holds, create tickets" --> P
  K -- "seat freed" --> R
  G -- "signed webhook, retried" --> A
```

### Sign-in

I used JWT. The API is stateless, and the same token works for REST and for the WebSocket handshake, so both are checked the same way. The short-lived access token (15 minutes) lives only in the web app's memory (Redux), never in `localStorage`, so a script injected into the page can't read a stored copy. The refresh token is an `httpOnly` cookie the page can't read at all. On reload or expiry, the app asks `/auth/refresh` for a new access token.

## Database

PostgreSQL through Prisma. The full model is in `api/prisma/schema.prisma`. Money is whole poisha, percentages are basis points (1200 = 12%), and times are stored in UTC.

| Table | What it holds | Keys and indexes |
| --- | --- | --- |
| `roles`, `users` | Two roles, two seeded users | unique `user_name`, unique `email` |
| `venues`, `sections`, `seats` | The hall. Another hall is new rows, not new code | unique (`venue_id`, `code`); unique (`section_id`, `row`, `number`) |
| `events` | A show and its rules: max seats, hold minutes, early bird, group, fee, VAT | unique (`venue_id`, `starts_at`); index (`organizer_id`) |
| `coupons`, `refund_tiers` | Coupon codes and refund tiers per event | unique (`event_id`, `code`); unique (`event_id`, `min_hours_before`) |
| `bookings` | One hold, from Hold until paid, expired, cancelled or refund due. The price is saved here | unique (`user_id`, `idempotency_key`); index (`event_id`, `paid_at`); index (`event_id`, `held_at`); index (`status`, `paid_at`) |
| `booking_seats` | The seats of a booking and what each one cost, kept after a cancel | unique (`booking_id`, `seat_id`); index (`seat_id`); index (`cancelled_at`) |
| `seat_claims` | Who has a seat right now. This is what stops a double sale | primary key (`event_id`, `seat_id`); index (`booking_id`) |
| `payments` | Payment attempts. A booking can retry after a failure | unique `payment_ref`; index (`booking_id`) |
| `webhook_events` | Every webhook received, rejected ones too. Nothing is deleted | index (`payment_ref`) |
| `tickets` | One ticket per paid seat | unique `booking_seat_id` |

Every table except `seat_claims` has a numeric `id` for joins and a random 12-character `uid`, the only id the API shows.

## Trade-offs

- **Row locks plus a unique key, not `SERIALIZABLE`.** Locking the whole seat row makes a competing hold wait a few milliseconds instead of failing and retrying. The cost is that holds in the same row run one at a time (D1, C1).
- **Cursor paging in the booking list.** Page 5,000 is as fast as page 1, but you can only go to the next or previous page (C4).
- **Expiry needs no worker.** A hold carries its own `expires_at`, so a new hold can take seats from an expired one even if the worker is down (TC-14). The worker only exists to tell open seat maps sooner.
- **Ticket job that looks for missing tickets.** It is a bit more work than "one job per payment", but a crash between commit and queue can't lose a ticket (C3).
- **Fake gateway inside the API.** It is simpler to run, and it still goes through real HTTP, signing and retries.
- **Email search with `ILIKE`.** Fine for 20,000 customers. A trigram index would be the next step.

## What is unfinished

- **D5:** the "idea I tried and dropped" sentence in DECISIONS.md is still to be written.
- **Seats per section report:** about 240 ms on the big data. It is under 300 ms, but close.
- **`.env.example`** has placeholder values, not names only, so `docker compose up` works right after `cp`. The secrets in it are placeholders that must be changed for anything real.
- No bonus items: no CI, no live demo, no waiting list.

## Time spent

About _(fill in)_ hours.
