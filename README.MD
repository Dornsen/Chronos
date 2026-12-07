# Chronos

A shared calendar for planning time: personal and team calendars with roles,
events of three kinds (arrangements, reminders, tasks), national holidays,
invitations and reminders by email, and a private mood tracker with notes.

- **Frontend** (`web/`): React + Vite, served by nginx in Docker.
- **Backend** (`api/`): Node.js 22, Express 5, MongoDB 7 with Mongoose.
- **API reference**: [`api_docs.MD`](api_docs.MD) — every endpoint with its body, answer and errors.

## Requirements

- [Docker](https://docs.docker.com/get-docker/) with Docker Compose v2 — enough to run everything.
- For development without Docker: Node.js 22+ and npm (MongoDB can still run in Docker).

## Quick start

```bash
git clone https://github.com/Dornsen/Chronos.git
cd Chronos
cp api/.env.example api/.env      # optional: fill in SMTP_* to send real letters
docker compose up --build
```

| Service | Address |
| --- | --- |
| Frontend | http://localhost:5173 |
| API | http://localhost:5000/api (health check: `/api/health`, also pings the database) |
| MongoDB | `127.0.0.1:27017`, reachable only from this machine |

Without `api/.env` the app still starts: letters are not sent but printed to the API log
(`docker compose logs api`), including the email confirmation link.

## Configuration (`api/.env`)

In Docker, `MONGO_URI`, `PORT` and `CLIENT_ORIGIN` are set by `docker-compose.yml`;
everything else comes from `api/.env`.

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `5000` | API port |
| `MONGO_URI` | `mongodb://localhost:27017/chronos` | MongoDB connection string |
| `CLIENT_ORIGIN` | `http://localhost:5173` | Frontend address: allowed by CORS, used in links inside letters |
| `JWT_SECRET` | dev-only value | Secret for signing tokens. **Required** when `NODE_ENV=production` |
| `JWT_EXPIRES_IN` | `7d` | Token lifetime |
| `NAGER_BASE_URL` | `https://date.nager.at/api/v3` | Public holidays API (free, no key) |
| `HOLIDAYS_TIMEOUT_MS` | `5000` | Timeout of a holidays API request |
| `SMTP_HOST` | empty | SMTP server. Empty: letters are only logged |
| `SMTP_PORT` | `587` | `465` (TLS) or `587` (STARTTLS) |
| `SMTP_SECURE` | by port | `true` for 465, `false` for 587 |
| `SMTP_USER`, `SMTP_PASS` | empty | SMTP login. For Gmail: an [app password](https://myaccount.google.com/apppasswords) |
| `MAIL_FROM` | `Chronos <no-reply@chronos.local>` | Sender of the letters |
| `EMAIL_VERIFICATION` | `on` | `off`: new accounts can sign in without confirming the email |
| `API_PUBLIC_URL` | `http://localhost:5000` | How the browser reaches the API: the confirmation link points here |
| `AUTH_RATE_LIMIT` | `10` | Sign-in / sign-up / resend requests a minute from one IP; `0` = no limit |

The frontend has one setting, `VITE_API_URL` (default `http://localhost:5000`). Vite builds it
into the bundle, so in Docker it is a build argument: `VITE_API_URL=... docker compose up --build`.

## Development without Docker

```bash
docker compose up -d mongo         # or any local MongoDB

cd api
cp .env.example .env
npm install
npm run dev                        # restarts on changes

cd ../web
cp .env.example .env
npm install
npm run dev                        # http://localhost:5173
```

## Tests and code style

```bash
docker compose up -d mongo
cd api
npm test        # ~280 tests: every endpoint, roles, dates, letters, reminders, mood
npm run lint    # ESLint with the Airbnb style guide
```

- Tests use the same MongoDB but a separate database, `chronos_test`, and wipe it between tests
  (they refuse to run against a database whose name does not end with `_test`).
- No real network: the holidays API and SMTP are replaced with small fake servers.
  Letters land in an in-memory outbox that tests read.
- The style is [Airbnb JavaScript](https://github.com/airbnb/javascript) (`eslint-config-airbnb-base`).
  The few deviations, each with its reason, are in [`api/.eslintrc.cjs`](api/.eslintrc.cjs).

## Backend structure

```
api/src/
  server.js        connects to MongoDB, starts HTTP and the reminder worker
  app.js           Express: security headers, CORS, JSON, routes, error handler
  config/          environment variables and constants
  routes/          URL -> controller (+ auth and rate limit middleware)
  controllers/     thin: read the request, call a service, send the answer
  services/        all the logic: access rules, events, holidays, letters, mood...
  models/          Mongoose schemas: User, Calendar, Event, MoodEntry, Note, HolidayCache
  middleware/      JWT check, rate limit, one place that turns errors into JSON
  utils/           dates, validation, error helpers
api/test/          node:test suites, one per area
```

Docker starts the services in order — MongoDB, then the API once the database answers, then the
frontend once `/api/health` is OK. On `docker compose stop` the API finishes open requests and the
current reminder pass before it exits.

A request goes `route → controller → service → model`. Services never see `req`/`res`;
they throw `HttpError(status, message, details)`, and the error middleware answers with
`{ "error": "...", "details": { "field": "..." } }`. The same format is used for every error.

## How the backend works

### Accounts

- Sign-up takes email, login, name, password and a country. The password is stored as a
  bcrypt hash. Two calendars are created at once: the main one and the holidays one.
- The email must be confirmed: the letter holds a one-time link (24 h); only its SHA-256 hash
  is stored. Until then sign-in answers `403`.
- Sign-in accepts a login or an email and returns a JWT. A wrong password and an unknown user
  get the same answer, so nobody can probe which accounts exist.
- Sign-in, sign-up and "resend the letter" are limited per IP (`429`).
- Changing the password signs out every other session: tokens issued before the change are rejected.
- Deleting the account (confirmed with the password) removes the user's calendars with their
  events, their membership elsewhere, invitations, mood history and notes.

### Calendars, roles and rights

Every calendar has members with a role: `owner` (one per calendar), `editor`, `viewer`.

| Action | owner | editor | viewer |
| --- | --- | --- | --- |
| See the calendar and its events | ✓ | ✓ | ✓ |
| Create, edit, delete any event | ✓ | ✓ | |
| Mark a task as done | ✓ | ✓ | ✓ |
| Rename, recolor, delete the calendar, manage members | ✓ | | |

- A user who is not a member gets `404`, as if the calendar did not exist; a member without
  enough rights gets `403`.
- The main calendar cannot be deleted or hidden; the holidays calendar is read-only.
- Sharing: the owner adds people by email (they get a letter), changes roles, removes them;
  anyone but the owner can leave.
- Each member has personal settings for a shared calendar: hide it, and their own color
  for the events they create.

### Events, dates and time zones

- Three categories: `arrangement` (with an end, 60 minutes by default), `reminder` (a moment),
  `task` (a deadline that can be marked done).
- A timed event is a moment in time, stored in UTC; the client sends ISO dates with a zone,
  and every member sees it in their own time zone.
- An all-day event is a "floating" date (`2026-12-05`): the same day for everyone.
- The grid asks for a period and gets every event that overlaps it, so long events
  that started earlier are included. Search is a case-insensitive substring of name and description.

### Holidays

- Taken from the free [Nager.Date](https://date.nager.at) API for the user's country,
  national holidays only, stored as all-day events in the holidays calendar.
- Loaded lazily: when a period is shown, missing years are fetched (at most ±10 years from now).
- Answers are cached in MongoDB for 30 days. If the API is down, the old cache is used, the
  request still succeeds, and the API is not called again for 10 minutes.
- Changing the country in the profile replaces the holidays with the new country's.

### Invitations and letters

- An editor can invite anyone to an event by email. A registered user sees the event at once
  and can accept or decline; an unknown address gets a sign-up link, and the invitation waits
  until an account with that email is created and confirmed.
- Letters go through SMTP (nodemailer). A failed letter never fails the request: the answer
  says `emailSent: false`. User text is HTML-escaped in every letter.
- **Reminders**: an event can have `reminderMinutes` (0, 5, 10, 15, 30, 60, 120, 1440).
  A worker checks once a minute and emails the calendar members and accepted invitees.
  Each reminder is sent once (claimed atomically, safe with several API instances);
  moving the event schedules it again.

### Mood tracker and notes

- Once a day the user saves a mood level 1–5 and optional feelings from their own list.
  A day is stored as a local date (`YYYY-MM-DD`) in the user's time zone, not as a moment.
- Statistics are computed on the fly: average, distribution, streak, best month, and for every
  calendar how the mood on days with its events differs from other days.
- Notes can be attached to a day, an event or a calendar. Mood and notes are private: every
  query is filtered by the user from the token. Notes disappear together with their event or
  calendar, or when the author leaves the calendar.
- The tracker can be turned off in settings (data is kept), exported as JSON, or erased.

## Team

<!-- names and roles -->
